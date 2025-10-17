const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

class SupabaseManager {
    constructor(supabaseUrl, supabaseKey) {
        this.supabase = createClient(supabaseUrl, supabaseKey);
        console.log('Connected to Supabase database');
    }

    // User operations
    async getUserByUsername(username) {
        const { data, error } = await this.supabase
            .from('users')
            .select('*')
            .eq('username', username)
            .single();
        
        if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "not found"
        return data;
    }

    async getUserByEmail(email) {
        const { data, error } = await this.supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .single();
        
        if (error && error.code !== 'PGRST116') throw error;
        return data;
    }

    async createUser(userData) {
        const { username, email, password_hash, role = 'user', auth_provider = 'local' } = userData;
        
        const { data, error } = await this.supabase
            .from('users')
            .insert([{
                username,
                email,
                password_hash,
                role,
                auth_provider,
                email_verified: false,
                created_at: new Date().toISOString()
            }])
            .select()
            .single();
            
        if (error) throw error;
        return { lastID: data.id, ...data };
    }

    async setVerificationToken(userId, token) {
        const { error } = await this.supabase
            .from('users')
            .update({ verification_token: token })
            .eq('id', userId);
            
        if (error) throw error;
        return { changes: 1 };
    }

    async verifyEmailByToken(token) {
        // First, find user with token
        const { data: user, error: findError } = await this.supabase
            .from('users')
            .select('*')
            .eq('verification_token', token)
            .single();
            
        if (findError || !user) return null;
        
        // Update user as verified
        const { error: updateError } = await this.supabase
            .from('users')
            .update({ 
                email_verified: true, 
                verification_token: null,
                updated_at: new Date().toISOString()
            })
            .eq('id', user.id);
            
        if (updateError) throw updateError;
        return { id: user.id, email: user.email };
    }

    async setPasswordResetToken(email, token, expiresAt) {
        const { error } = await this.supabase
            .from('users')
            .update({ 
                reset_token: token, 
                reset_token_expires: expiresAt,
                updated_at: new Date().toISOString()
            })
            .eq('email', email);
            
        if (error) throw error;
        return { changes: 1 };
    }

    async resetPasswordByToken(token, new_hash) {
        // First, find user with valid reset token
        const { data: user, error: findError } = await this.supabase
            .from('users')
            .select('*')
            .eq('reset_token', token)
            .single();
            
        if (findError || !user) return { updated: false, reason: 'invalid' };
        
        const now = new Date();
        const exp = user.reset_token_expires ? new Date(user.reset_token_expires) : null;
        if (!exp || exp < now) return { updated: false, reason: 'expired' };
        
        // Update password and clear reset token
        const { error: updateError } = await this.supabase
            .from('users')
            .update({ 
                password_hash: new_hash, 
                reset_token: null, 
                reset_token_expires: null,
                updated_at: new Date().toISOString()
            })
            .eq('id', user.id);
            
        if (updateError) throw updateError;
        return { updated: true };
    }

    async updateUserPassword(userId, new_hash) {
        const { error } = await this.supabase
            .from('users')
            .update({ 
                password_hash: new_hash,
                updated_at: new Date().toISOString()
            })
            .eq('id', userId);
            
        if (error) throw error;
        return { changes: 1 };
    }

    // Technician operations
    async getAllTechnicians() {
        const { data, error } = await this.supabase
            .from('technicians')
            .select('*')
            .order('rating', { ascending: false });
            
        if (error) throw error;
        return data || [];
    }

    async getTechniciansByService(service) {
        const { data, error } = await this.supabase
            .from('technicians')
            .select('*')
            .ilike('service', service)
            .order('rating', { ascending: false });
            
        if (error) throw error;
        return data || [];
    }

    async getTechnicianById(id) {
        const { data, error } = await this.supabase
            .from('technicians')
            .select('*')
            .eq('id', id)
            .single();
            
        if (error && error.code !== 'PGRST116') throw error;
        return data;
    }

    async addTechnician(technicianData) {
        const { name, service, phone, email, address, image_url = null, rating = 0, experience_years = 0, description = '' } = technicianData;
        
        const { data, error } = await this.supabase
            .from('technicians')
            .insert([{
                name,
                service,
                phone,
                email,
                address,
                image_url,
                rating,
                reviews_count: 0,
                experience_years,
                description,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }])
            .select()
            .single();
            
        if (error) throw error;
        return data;
    }

    // Request operations
    async addTechnicianRequest(requestData) {
        const { requester_email, name, service, phone, email, address, rating, description } = requestData;
        
        const { data, error } = await this.supabase
            .from('technician_requests')
            .insert([{
                requester_email,
                name,
                service,
                phone,
                email,
                address,
                rating,
                description,
                status: 'pending',
                created_at: new Date().toISOString()
            }])
            .select()
            .single();
            
        if (error) throw error;
        return { lastID: data.id };
    }

    async getAllRequests() {
        const { data, error } = await this.supabase
            .from('technician_requests')
            .select('*')
            .order('created_at', { ascending: false });
            
        if (error) throw error;
        return data || [];
    }

    async updateRequestStatus(id, status, admin_notes = '') {
        const { error } = await this.supabase
            .from('technician_requests')
            .update({ 
                status, 
                admin_notes, 
                reviewed_at: new Date().toISOString() 
            })
            .eq('id', id);
            
        if (error) throw error;
        return { changes: 1 };
    }

    // Review operations
    async addReview(reviewData) {
        const { technician_id, reviewer_name, reviewer_email, rating, comment } = reviewData;
        
        const { data, error } = await this.supabase
            .from('reviews')
            .insert([{
                technician_id,
                reviewer_name,
                reviewer_email,
                rating,
                comment,
                created_at: new Date().toISOString()
            }])
            .select()
            .single();
            
        if (error) throw error;
        
        await this.updateTechnicianRating(technician_id);
        return { lastID: data.id };
    }

    async getReviewsForTechnician(technician_id) {
        const { data, error } = await this.supabase
            .from('reviews')
            .select('*')
            .eq('technician_id', technician_id)
            .order('created_at', { ascending: false });
            
        if (error) throw error;
        return data || [];
    }

    async updateTechnicianRating(technician_id) {
        const { data: reviews, error } = await this.supabase
            .from('reviews')
            .select('rating')
            .eq('technician_id', technician_id);
            
        if (error) throw error;
        
        if (reviews && reviews.length > 0) {
            const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
            
            const { error: updateError } = await this.supabase
                .from('technicians')
                .update({ 
                    rating: Math.round(avgRating * 10) / 10, // Round to 1 decimal
                    reviews_count: reviews.length,
                    updated_at: new Date().toISOString()
                })
                .eq('id', technician_id);
                
            if (updateError) throw updateError;
        }
    }

    // Generic query method (for compatibility with existing code)
    async allAsync(query, ...params) {
        // This is a fallback for any direct SQL queries
        // In practice, we should use specific methods above
        throw new Error('Direct SQL queries not supported with Supabase. Use specific methods.');
    }

    // Initialization and seeding
    async initializeTables() {
        // Tables are created via Supabase dashboard or migration scripts
        // This method is kept for compatibility but doesn't need to do anything
        console.log('Tables should be created in Supabase dashboard');
        return;
    }

    async seedData() {
        try {
            // Check if admin user exists
            const adminExists = await this.getUserByUsername('admin');
            
            if (!adminExists) {
                const passwordHash = await bcrypt.hash('admin', 10);
                await this.createUser({
                    username: 'admin',
                    email: 'admin@hubliconnect.com',
                    password_hash: passwordHash,
                    role: 'admin'
                });
                // Mark admin as verified
                const admin = await this.getUserByUsername('admin');
                await this.supabase
                    .from('users')
                    .update({ email_verified: true })
                    .eq('id', admin.id);
            }

            // Check if sample technicians exist
            const { count } = await this.supabase
                .from('technicians')
                .select('*', { count: 'exact', head: true });
            
            if (count === 0) {
                const sampleTechnicians = [
                    {
                        name: 'Rajesh Kumar',
                        service: 'Plumber',
                        phone: '+91 9876543210',
                        email: 'rajesh.plumber@gmail.com',
                        address: 'Vidyanagar, Hubli',
                        rating: 4.5,
                        reviews_count: 23,
                        experience_years: 8,
                        description: 'Expert in pipe repairs, bathroom fittings, and water system maintenance.',
                        image_url: 'https://via.placeholder.com/96?text=Plumber'
                    },
                    {
                        name: 'Suresh Electricals',
                        service: 'Electrician',
                        phone: '+91 9123456789',
                        email: 'suresh.electric@yahoo.com',
                        address: 'Gokul Road, Hubli',
                        rating: 4.2,
                        reviews_count: 18,
                        experience_years: 10,
                        description: 'Residential and commercial electrical work, wiring, and appliance repair.',
                        image_url: 'https://via.placeholder.com/96?text=Electrician'
                    },
                    {
                        name: 'Manjunath AC Services',
                        service: 'AC Technician',
                        phone: '+91 8765432109',
                        email: 'manju.ac@gmail.com',
                        address: 'Keshwapur, Hubli',
                        rating: 4.7,
                        reviews_count: 31,
                        experience_years: 6,
                        description: 'AC installation, repair, and maintenance for all brands.',
                        image_url: 'https://via.placeholder.com/96?text=AC'
                    },
                    {
                        name: 'Ravi Carpenter Works',
                        service: 'Carpenter',
                        phone: '+91 7654321098',
                        email: 'ravi.carpenter@hotmail.com',
                        address: 'Deshpande Nagar, Hubli',
                        rating: 4.3,
                        reviews_count: 15,
                        experience_years: 12,
                        description: 'Custom furniture, door/window repair, and interior carpentry work.',
                        image_url: 'https://via.placeholder.com/96?text=Carpenter'
                    },
                    {
                        name: 'Anand Painting Services',
                        service: 'Painter',
                        phone: '+91 6543210987',
                        email: 'anand.painting@gmail.com',
                        address: 'Hosur Road, Hubli',
                        rating: 4.0,
                        reviews_count: 12,
                        experience_years: 7,
                        description: 'Interior and exterior painting, wallpaper installation, and color consultation.',
                        image_url: 'https://via.placeholder.com/96?text=Painter'
                    }
                ];

                const { error } = await this.supabase
                    .from('technicians')
                    .insert(sampleTechnicians.map(tech => ({
                        ...tech,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    })));

                if (error) throw error;
            }
        } catch (error) {
            console.error('Error seeding data:', error);
        }
    }

    close() {
        // Supabase client doesn't need explicit closing
        console.log('Supabase connection closed');
    }
}

module.exports = SupabaseManager;