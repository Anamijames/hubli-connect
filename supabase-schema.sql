-- Supabase SQL Schema for Hubli Connect
-- Run this in your Supabase SQL Editor to create all necessary tables

-- Enable UUID extension for better primary keys (optional)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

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

-- Backward-compatible migration in case table already exists
ALTER TABLE technicians ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Backfill dummy images for existing technicians where missing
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

-- Create indexes for better performance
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

-- Create a function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers to auto-update updated_at
CREATE OR REPLACE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER update_technicians_updated_at
    BEFORE UPDATE ON technicians
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS) policies for better security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE technician_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

-- Allow public read access to technicians and reviews (they're meant to be public)
CREATE POLICY "Allow public read access to technicians" ON technicians
    FOR SELECT USING (true);

CREATE POLICY "Allow public read access to reviews" ON reviews
    FOR SELECT USING (true);

-- Allow public insert for technician requests (anyone can submit)
CREATE POLICY "Allow public insert to technician_requests" ON technician_requests
    FOR INSERT WITH CHECK (true);

-- Allow public insert for reviews (anyone can leave reviews)
CREATE POLICY "Allow public insert to reviews" ON reviews
    FOR INSERT WITH CHECK (true);

-- Note: Admin operations will be handled server-side with service_role key
-- Regular user operations will use the anon key with RLS policies

-- Optional: Create a view for technicians with average ratings
-- Drop first to allow column shape changes safely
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
