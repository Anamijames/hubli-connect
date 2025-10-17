-- ===================================================================
-- COMPLETE SUPABASE SETUP FOR HUBLI CONNECT
-- Run this entire script in your Supabase SQL Editor
-- ===================================================================

-- Enable UUID extension for better primary keys (optional but recommended)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ===================================================================
-- 1. CREATE TABLES
-- ===================================================================

-- Users table for authentication
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(50) DEFAULT 'user',
    auth_provider VARCHAR(50) DEFAULT 'local',
    email_verified BOOLEAN DEFAULT FALSE,
    verification_token TEXT,
    reset_token TEXT,
    reset_token_expires TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Technicians table
CREATE TABLE IF NOT EXISTS technicians (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    service VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    email VARCHAR(255),
    address TEXT,
    image_url TEXT,
    rating DECIMAL(3,1) DEFAULT 0,
    reviews_count INTEGER DEFAULT 0,
    experience_years INTEGER DEFAULT 0,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure image_url exists if table was created earlier
ALTER TABLE technicians ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Technician requests table
CREATE TABLE IF NOT EXISTS technician_requests (
    id BIGSERIAL PRIMARY KEY,
    requester_email VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    service VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    email VARCHAR(255),
    address TEXT,
    rating DECIMAL(3,1),
    description TEXT,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    admin_notes TEXT
);

-- Reviews table
CREATE TABLE IF NOT EXISTS reviews (
    id BIGSERIAL PRIMARY KEY,
    technician_id BIGINT NOT NULL REFERENCES technicians(id) ON DELETE CASCADE,
    reviewer_name VARCHAR(255) NOT NULL,
    reviewer_email VARCHAR(255),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- 2. CREATE INDEXES FOR PERFORMANCE
-- ===================================================================

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token);
CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token);

CREATE INDEX IF NOT EXISTS idx_technicians_service ON technicians(service);
CREATE INDEX IF NOT EXISTS idx_technicians_rating ON technicians(rating DESC);

CREATE INDEX IF NOT EXISTS idx_technician_requests_status ON technician_requests(status);
CREATE INDEX IF NOT EXISTS idx_technician_requests_created_at ON technician_requests(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_technician_id ON reviews(technician_id);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON reviews(created_at DESC);

-- ===================================================================
-- 3. CREATE TRIGGERS FOR AUTO-UPDATING TIMESTAMPS
-- ===================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for auto-updating updated_at
CREATE OR REPLACE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER update_technicians_updated_at
    BEFORE UPDATE ON technicians
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ===================================================================
-- 4. ENABLE ROW LEVEL SECURITY
-- ===================================================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE technician_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

-- ===================================================================
-- 5. CREATE RLS POLICIES
-- ===================================================================

-- Allow public read access to technicians (they're meant to be public)
CREATE POLICY "Allow public read access to technicians" ON technicians
    FOR SELECT USING (true);

-- Allow public read access to reviews
CREATE POLICY "Allow public read access to reviews" ON reviews
    FOR SELECT USING (true);

-- Allow public insert for technician requests (anyone can submit)
CREATE POLICY "Allow public insert to technician_requests" ON technician_requests
    FOR INSERT WITH CHECK (true);

-- Allow public insert for reviews (anyone can leave reviews)
CREATE POLICY "Allow public insert to reviews" ON reviews
    FOR INSERT WITH CHECK (true);

-- ===================================================================
-- 6. INSERT SAMPLE DATA
-- ===================================================================

-- Insert admin user (password is 'admin' hashed with bcrypt)
INSERT INTO users (username, email, password_hash, role, email_verified, created_at, updated_at) 
VALUES (
    'admin',
    'admin@hubliconnect.com',
    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', -- bcrypt hash of 'admin'
    'admin',
    true,
    NOW(),
    NOW()
) ON CONFLICT (username) DO NOTHING;

-- Insert sample technicians
INSERT INTO technicians (name, service, phone, email, address, image_url, rating, reviews_count, experience_years, description, created_at, updated_at) VALUES
(
    'Rajesh Kumar',
    'Plumber',
    '+91 9876543210',
    'rajesh.plumber@gmail.com',
'Vidyanagar, Hubli',
    'https://via.placeholder.com/96?text=Plumber',
    4.5,
    23,
    8,
    'Expert in pipe repairs, bathroom fittings, and water system maintenance.',
    NOW(),
    NOW()
),
(
    'Suresh Electricals',
    'Electrician',
    '+91 9123456789',
    'suresh.electric@yahoo.com',
'Gokul Road, Hubli',
    'https://via.placeholder.com/96?text=Electrician',
    4.2,
    18,
    10,
    'Residential and commercial electrical work, wiring, and appliance repair.',
    NOW(),
    NOW()
),
(
    'Manjunath AC Services',
    'AC Technician',
    '+91 8765432109',
    'manju.ac@gmail.com',
'Keshwapur, Hubli',
    'https://via.placeholder.com/96?text=AC',
    4.7,
    31,
    6,
    'AC installation, repair, and maintenance for all brands.',
    NOW(),
    NOW()
),
(
    'Ravi Carpenter Works',
    'Carpenter',
    '+91 7654321098',
    'ravi.carpenter@hotmail.com',
'Deshpande Nagar, Hubli',
    'https://via.placeholder.com/96?text=Carpenter',
    4.3,
    15,
    12,
    'Custom furniture, door/window repair, and interior carpentry work.',
    NOW(),
    NOW()
),
(
    'Anand Painting Services',
    'Painter',
    '+91 6543210987',
    'anand.painting@gmail.com',
'Hosur Road, Hubli',
    'https://via.placeholder.com/96?text=Painter',
    4.0,
    12,
    7,
    'Interior and exterior painting, wallpaper installation, and color consultation.',
    NOW(),
    NOW()
)
ON CONFLICT DO NOTHING;

-- Insert sample reviews
INSERT INTO reviews (technician_id, reviewer_name, reviewer_email, rating, comment, created_at) VALUES
(1, 'Priya Sharma', 'priya.s@gmail.com', 5, 'Excellent work! Fixed my kitchen pipe leak quickly and professionally.', NOW() - INTERVAL '5 days'),
(1, 'Amit Patel', 'amit.patel@yahoo.com', 4, 'Good service, arrived on time and completed the work efficiently.', NOW() - INTERVAL '10 days'),
(1, 'Sunita Rao', 'sunita.rao@hotmail.com', 5, 'Very skilled and honest pricing. Will definitely call again.', NOW() - INTERVAL '15 days'),

(2, 'Manoj Kumar', 'manoj.k@gmail.com', 4, 'Professional electrical work. Safety-conscious and clean work.', NOW() - INTERVAL '3 days'),
(2, 'Geeta Singh', 'geeta.singh@gmail.com', 4, 'Fixed my ceiling fan and added new switches. Good work overall.', NOW() - INTERVAL '8 days'),

(3, 'Ravi Nair', 'ravi.nair@gmail.com', 5, 'Best AC service in Hubli! Reasonable rates and quick service.', NOW() - INTERVAL '2 days'),
(3, 'Deepa Joshi', 'deepa.j@yahoo.com', 5, 'Excellent AC installation. Very professional team.', NOW() - INTERVAL '12 days'),
(3, 'Kiran Desai', 'kiran.desai@gmail.com', 4, 'Good maintenance service. AC is working perfectly now.', NOW() - INTERVAL '20 days'),

(4, 'Lakshmi Iyer', 'lakshmi.iyer@gmail.com', 4, 'Beautiful custom wardrobe. Good craftsmanship and finishing.', NOW() - INTERVAL '7 days'),
(4, 'Ramesh Gowda', 'ramesh.gowda@hotmail.com', 5, 'Excellent carpentry work. Made a perfect study table for my son.', NOW() - INTERVAL '18 days'),

(5, 'Meera Kulkarni', 'meera.k@gmail.com', 4, 'Good painting work. Colors look exactly as we wanted.', NOW() - INTERVAL '6 days'),
(5, 'Sanjay Patil', 'sanjay.patil@yahoo.com', 4, 'Professional exterior painting. House looks brand new!', NOW() - INTERVAL '14 days')
ON CONFLICT DO NOTHING;

-- Insert sample technician request
INSERT INTO technician_requests (requester_email, name, service, phone, email, address, rating, description, status, created_at) VALUES
(
    'user@example.com',
    'Gopal Bike Service',
    'Bike Mechanic',
    '+91 9876543211',
    'gopal.bikes@gmail.com',
    'Old Hubli Market',
    4.5,
    'Expert bike mechanic with 15 years experience. Specializes in all bike brands.',
    'pending',
    NOW() - INTERVAL '1 day'
),
(
    'resident@hubli.com',
    'Shanti Tailoring',
    'Tailor',
    '+91 8765432110',
    'shanti.tailor@yahoo.com',
    'Koppikar Road, Hubli',
    4.8,
    'Professional tailoring services for all types of clothing alterations.',
    'approved',
    NOW() - INTERVAL '3 days'
)
ON CONFLICT DO NOTHING;

-- ===================================================================
-- Backfill dummy images for any existing technicians missing image_url
UPDATE technicians
SET image_url = CASE
  WHEN service ILIKE '%plumb%' THEN 'https://via.placeholder.com/96?text=Plumber'
  WHEN service ILIKE '%electric%' THEN 'https://via.placeholder.com/96?text=Electrician'
  WHEN service ILIKE '%ac%' OR service ILIKE '%air%' THEN 'https://via.placeholder.com/96?text=AC'
  WHEN service ILIKE '%carp%' THEN 'https://via.placeholder.com/96?text=Carpenter'
  WHEN service ILIKE '%paint%' THEN 'https://via.placeholder.com/96?text=Painter'
  ELSE 'https://via.placeholder.com/96?text=Tech'
END
WHERE (image_url IS NULL OR image_url = '');

-- 7. CREATE HELPFUL VIEWS (OPTIONAL)
-- ===================================================================

-- View to see technicians with calculated ratings
DROP VIEW IF EXISTS technicians_with_stats;
CREATE VIEW technicians_with_stats AS
SELECT 
    t.id,
    t.name,
    t.service,
    t.phone,
    t.email,
    t.address,
    t.image_url,
    t.rating,
    t.reviews_count,
    t.experience_years,
    t.description,
    t.created_at,
    t.updated_at,
    COALESCE(r.avg_rating, 0) AS calculated_rating,
    COALESCE(r.review_count, 0) AS calculated_review_count
FROM technicians t
LEFT JOIN LATERAL (
    SELECT AVG(r2.rating) AS avg_rating, COUNT(r2.id) AS review_count
    FROM reviews r2
    WHERE r2.technician_id = t.id
) r ON TRUE;

-- ===================================================================
-- VERIFICATION QUERIES - Run these to see your data
-- ===================================================================

-- Check if tables were created successfully
SELECT 
    table_name,
    table_type
FROM information_schema.tables 
WHERE table_schema = 'public' 
    AND table_name IN ('users', 'technicians', 'technician_requests', 'reviews')
ORDER BY table_name;

-- Count records in each table
SELECT 
    (SELECT COUNT(*) FROM users) as users_count,
    (SELECT COUNT(*) FROM technicians) as technicians_count,
    (SELECT COUNT(*) FROM technician_requests) as requests_count,
    (SELECT COUNT(*) FROM reviews) as reviews_count;

-- Show sample data
SELECT 'USERS' as table_name, username, email, role, email_verified FROM users
UNION ALL
SELECT 'TECHNICIANS', name, service, phone, rating::text FROM technicians LIMIT 3
UNION ALL  
SELECT 'REVIEWS', reviewer_name, technician_id::text, rating::text, LEFT(comment, 50) FROM reviews LIMIT 3;

-- Success message
SELECT '✅ DATABASE SETUP COMPLETE! Your Hubli Connect database is ready.' as status;