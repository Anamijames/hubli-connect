const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
require('dotenv').config();

const SupabaseManager = require('./supabase-db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key';

// Initialize database
let db;
const initDatabase = async () => {
    if (!process.env.SUPABASE_URL) {
        throw new Error('SUPABASE_URL must be set in environment variables');
    }
    // Prefer service role key for server-side operations to bypass RLS
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (!supabaseKey) {
        throw new Error('Missing Supabase key. Set SUPABASE_SERVICE_ROLE_KEY (recommended) or SUPABASE_ANON_KEY');
    }
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
        console.warn('Warning: Using SUPABASE_ANON_KEY for server-side DB access. Set SUPABASE_SERVICE_ROLE_KEY to avoid RLS issues.');
    }
    db = new SupabaseManager(process.env.SUPABASE_URL, supabaseKey);
    await db.initializeTables();
    await db.seedData();
};

// Initialize database on startup
initDatabase().catch(console.error);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static('public'));

// Email transporter setup
let emailTransporter;
if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS &&
    !process.env.EMAIL_USER.includes('your-email') && 
    !process.env.EMAIL_PASS.includes('your-app-password')) {
    try {
        emailTransporter = nodemailer.createTransporter({
            host: process.env.EMAIL_HOST,
            port: process.env.EMAIL_PORT || 587,
            secure: false,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
        console.log('📧 Email transporter configured');
    } catch (error) {
        console.warn('⚠️  Email configuration failed:', error.message);
        emailTransporter = null;
    }
} else {
    console.log('📧 Email not configured (using placeholder values)');
    emailTransporter = null;
}

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const token = req.cookies.authToken || req.headers.authorization?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        res.status(403).json({ error: 'Invalid token.' });
    }
};

// Admin middleware
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Access denied. Admin required.' });
    }
    next();
};

// Routes

// Serve main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Authentication routes
app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        // Find user
        const user = await db.getUserByUsername(username);
        if (!user) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        // Verify password
        const isValidPassword = await bcrypt.compare(password, user.password_hash);
        if (!isValidPassword) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        // Check email verification for non-admin users
        if (user.role !== 'admin' && !user.email_verified) {
            return res.status(403).json({ 
                error: 'Email not verified', 
                needsVerification: true,
                email: user.email 
            });
        }

        // Generate JWT token
        const token = jwt.sign(
            { 
                id: user.id, 
                username: user.username, 
                email: user.email, 
                role: user.role 
            }, 
            JWT_SECRET, 
            { expiresIn: '7d' }
        );

        // Set cookie
        res.cookie('authToken', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });

        res.json({
            message: 'Login successful',
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('authToken');
    res.json({ message: 'Logout successful' });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
    res.json({
        user: {
            id: req.user.id,
            username: req.user.username,
            email: req.user.email,
            role: req.user.role
        }
    });
});

app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password, confirmPassword } = req.body;
        
        // Validation
        if (!username || !email || !password) {
            return res.status(400).json({ error: 'Username, email, and password are required' });
        }
        if (password !== confirmPassword) {
            return res.status(400).json({ error: 'Passwords do not match' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }
        
        // Check if user already exists
        const existingUser = await db.getUserByUsername(username);
        if (existingUser) {
            return res.status(409).json({ error: 'Username already exists' });
        }
        const existingEmail = await db.getUserByEmail(email);
        if (existingEmail) {
            return res.status(409).json({ error: 'Email already registered' });
        }
        
        // Hash password and create user
        const passwordHash = await bcrypt.hash(password, 10);
        const result = await db.createUser({
            username,
            email,
            password_hash: passwordHash
        });
        
        // Generate verification token
        const verificationToken = crypto.randomBytes(32).toString('hex');
        await db.setVerificationToken(result.lastID, verificationToken);
        
        // Send verification email if configured
        let emailSent = false;
        if (emailTransporter) {
            try {
                const baseUrl = process.env.BASE_URL || `http://localhost:${PORT}`;
                await emailTransporter.sendMail({
                    from: process.env.EMAIL_USER,
                    to: email,
                    subject: 'Verify your email - Hubli Connect',
                    html: `
                        <h2>Welcome to Hubli Connect!</h2>
                        <p>Thank you for registering. Please click the link below to verify your email:</p>
                        <a href="${baseUrl}/?verify=${verificationToken}" 
                           style="background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
                           Verify Email
                        </a>
                        <p>Or copy and paste this link: ${baseUrl}/?verify=${verificationToken}</p>
                        <p>This link will expire in 24 hours.</p>
                    `
                });
                emailSent = true;
            } catch (emailError) {
                console.error('Failed to send verification email:', emailError);
            }
        }
        
        res.status(201).json({
            message: 'Registration successful',
            emailSent,
            verificationToken: emailSent ? undefined : verificationToken // Only return token if email not sent
        });
        
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/auth/verify-email', async (req, res) => {
    try {
        const { token } = req.body;
        
        if (!token) {
            return res.status(400).json({ error: 'Verification token required' });
        }
        
        const result = await db.verifyEmailByToken(token);
        if (!result) {
            return res.status(400).json({ error: 'Invalid or expired verification token' });
        }
        
        res.json({ message: 'Email verified successfully' });
    } catch (error) {
        console.error('Email verification error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/auth/request-password-reset', async (req, res) => {
    try {
        const { email } = req.body;
        
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }
        
        const user = await db.getUserByEmail(email);
        if (!user) {
            // Don't reveal if email exists
            return res.json({ message: 'If the email exists, a reset link has been sent' });
        }
        
        // Generate reset token
        const resetToken = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 3600000).toISOString(); // 1 hour
        await db.setPasswordResetToken(email, resetToken, expiresAt);
        
        // Send reset email if configured
        if (emailTransporter) {
            try {
                const baseUrl = process.env.BASE_URL || `http://localhost:${PORT}`;
                await emailTransporter.sendMail({
                    from: process.env.EMAIL_USER,
                    to: email,
                    subject: 'Password Reset - Hubli Connect',
                    html: `
                        <h2>Password Reset Request</h2>
                        <p>You requested a password reset. Click the link below to reset your password:</p>
                        <a href="${baseUrl}/?reset=${resetToken}" 
                           style="background: #dc3545; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
                           Reset Password
                        </a>
                        <p>Or copy and paste this link: ${baseUrl}/?reset=${resetToken}</p>
                        <p>This link will expire in 1 hour.</p>
                        <p>If you didn't request this, please ignore this email.</p>
                    `
                });
            } catch (emailError) {
                console.error('Failed to send reset email:', emailError);
            }
        }
        
        res.json({ message: 'If the email exists, a reset link has been sent' });
    } catch (error) {
        console.error('Password reset request error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/auth/reset-password', async (req, res) => {
    try {
        const { token, password, confirmPassword } = req.body;
        
        if (!token || !password) {
            return res.status(400).json({ error: 'Token and password are required' });
        }
        if (password !== confirmPassword) {
            return res.status(400).json({ error: 'Passwords do not match' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }
        
        const passwordHash = await bcrypt.hash(password, 10);
        const result = await db.resetPasswordByToken(token, passwordHash);
        
        if (!result.updated) {
            const message = result.reason === 'expired' 
                ? 'Reset token has expired. Please request a new one.'
                : 'Invalid reset token';
            return res.status(400).json({ error: message });
        }
        
        res.json({ message: 'Password reset successfully' });
    } catch (error) {
        console.error('Password reset error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Technicians routes
app.get('/api/technicians', async (req, res) => {
    try {
        const { service } = req.query;
        let technicians;
        
        if (service) {
            technicians = await db.getTechniciansByService(service);
        } else {
            technicians = await db.getAllTechnicians();
        }
        
        res.json(technicians);
    } catch (error) {
        console.error('Error fetching technicians:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/technicians/:id', async (req, res) => {
    try {
        const technician = await db.getTechnicianById(req.params.id);
        if (!technician) {
            return res.status(404).json({ error: 'Technician not found' });
        }
        
        const reviews = await db.getReviewsForTechnician(req.params.id);
        res.json({ ...technician, reviews });
    } catch (error) {
        console.error('Error fetching technician:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/technicians', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { name, service, phone, email, address, image_url, experience_years, description } = req.body;
        
        // Validate required fields
        if (!name || !service || !phone) {
            return res.status(400).json({ error: 'Name, service, and phone are required' });
        }

        const technician = await db.addTechnician({
            name, service, phone, email, address, image_url, experience_years, description
        });

        res.status(201).json(technician);
    } catch (error) {
        console.error('Error adding technician:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Request routes for non-admin users
app.post('/api/requests/technician', async (req, res) => {
    try {
        const { requester_email, name, service, phone, email, address, rating, description } = req.body;
        
        // Validate required fields
        if (!requester_email || !name || !service) {
            return res.status(400).json({ error: 'Requester email, name, and service are required' });
        }

        // Add request to database
        const result = await db.addTechnicianRequest({
            requester_email, name, service, phone, email, address, rating, description
        });

        // Send email notification to admin if email is configured
        if (emailTransporter && process.env.ADMIN_EMAIL) {
            try {
                await emailTransporter.sendMail({
                    from: process.env.EMAIL_USER,
                    to: process.env.ADMIN_EMAIL,
                    subject: 'New Technician Request - Hubli Connect',
                    html: `
                        <h2>New Technician Request</h2>
                        <p><strong>Requested by:</strong> ${requester_email}</p>
                        <p><strong>Technician Name:</strong> ${name}</p>
                        <p><strong>Service:</strong> ${service}</p>
                        <p><strong>Phone:</strong> ${phone || 'Not provided'}</p>
                        <p><strong>Email:</strong> ${email || 'Not provided'}</p>
                        <p><strong>Address:</strong> ${address || 'Not provided'}</p>
                        <p><strong>Rating:</strong> ${rating || 'Not provided'}</p>
                        <p><strong>Description:</strong> ${description || 'Not provided'}</p>
                        
                        <p>Please review this request in the admin panel.</p>
                    `
                });
            } catch (emailError) {
                console.error('Failed to send email notification:', emailError);
                // Don't fail the request if email fails
            }
        }

        res.status(201).json({
            message: 'Request submitted successfully. Admin will review it shortly.',
            requestId: result.lastID
        });
    } catch (error) {
        console.error('Error submitting technician request:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin routes for managing requests
app.get('/api/admin/requests', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const requests = await db.getAllRequests();
        res.json(requests);
    } catch (error) {
        console.error('Error fetching requests:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.patch('/api/admin/requests/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { status, admin_notes } = req.body;
        
        if (!['pending', 'approved', 'rejected'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        await db.updateRequestStatus(id, status, admin_notes);
        res.json({ message: 'Request updated successfully' });
    } catch (error) {
        console.error('Error updating request:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Reviews routes
app.post('/api/technicians/:id/reviews', async (req, res) => {
    try {
        const { technician_id } = req.params;
        const { reviewer_name, reviewer_email, rating, comment } = req.body;
        
        // Validate required fields
        if (!reviewer_name || !rating || rating < 1 || rating > 5) {
            return res.status(400).json({ error: 'Reviewer name and valid rating (1-5) are required' });
        }

        const review = await db.addReview({
            technician_id: req.params.id,
            reviewer_name,
            reviewer_email,
            rating,
            comment
        });

        res.status(201).json({ message: 'Review added successfully', reviewId: review.lastID });
    } catch (error) {
        console.error('Error adding review:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get unique services
app.get('/api/services', async (req, res) => {
    try {
        const { data: services, error } = await db.supabase
            .from('technicians')
            .select('service')
            .order('service');
        
        if (error) throw error;
        
        // Get unique services
        const uniqueServices = [...new Set(services.map(s => s.service))];
        res.json(uniqueServices);
    } catch (error) {
        console.error('Error fetching services:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('Shutting down gracefully...');
    db.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('Shutting down gracefully...');
    db.close();
    process.exit(0);
});

app.listen(PORT, () => {
    console.log(`🚀 Hubli Connect server running on http://localhost:${PORT}`);
    console.log(`📊 Admin login: admin/admin`);
});