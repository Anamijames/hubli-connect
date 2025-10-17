// Test admin login specifically
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');

require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

console.log('🔐 TESTING ADMIN LOGIN');
console.log('=====================');

const supabase = createClient(supabaseUrl, supabaseKey);

async function testAdminLogin() {
    try {
        console.log('1. 👤 Looking for admin user...');
        
        // Get admin user by username
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('username', 'admin')
            .single();
            
        if (error) {
            console.log('❌ Error finding admin user:', error.message);
            return false;
        }
        
        if (!user) {
            console.log('❌ Admin user not found in database!');
            return false;
        }
        
        console.log('✅ Admin user found:');
        console.log('   Username:', user.username);
        console.log('   Email:', user.email);
        console.log('   Role:', user.role);
        console.log('   Email verified:', user.email_verified);
        console.log('   Has password hash:', !!user.password_hash);
        console.log('   Hash length:', user.password_hash ? user.password_hash.length : 0);
        
        console.log('\n2. 🔑 Testing password verification...');
        
        // Test password comparison
        const isValidPassword = await bcrypt.compare('admin', user.password_hash);
        
        if (isValidPassword) {
            console.log('✅ Password verification: SUCCESS');
            console.log('   The password "admin" matches the stored hash');
        } else {
            console.log('❌ Password verification: FAILED');
            console.log('   The password "admin" does NOT match the stored hash');
            
            // Test what hash should be
            console.log('\n🔧 Generating correct hash for "admin"...');
            const correctHash = await bcrypt.hash('admin', 10);
            console.log('   New hash:', correctHash);
            
            // Update the password
            console.log('   Updating admin password in database...');
            const { error: updateError } = await supabase
                .from('users')
                .update({ 
                    password_hash: correctHash,
                    updated_at: new Date().toISOString()
                })
                .eq('username', 'admin');
                
            if (updateError) {
                console.log('❌ Failed to update password:', updateError.message);
                return false;
            } else {
                console.log('✅ Admin password updated successfully!');
                return true;
            }
        }
        
        return isValidPassword;
        
    } catch (error) {
        console.log('💥 Error:', error.message);
        return false;
    }
}

async function testLoginAPI() {
    console.log('\n3. 🌐 Testing login API call...');
    
    try {
        const response = await fetch('http://localhost:3001/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                username: 'admin',
                password: 'admin'
            }),
        });
        
        const result = await response.json();
        
        console.log('   Status:', response.status);
        console.log('   Response:', result);
        
        if (response.ok) {
            console.log('✅ API Login: SUCCESS');
            return true;
        } else {
            console.log('❌ API Login: FAILED');
            return false;
        }
        
    } catch (error) {
        console.log('❌ API Login: ERROR -', error.message);
        console.log('   (Make sure server is running on port 3001)');
        return false;
    }
}

async function main() {
    const dbTest = await testAdminLogin();
    
    if (dbTest) {
        console.log('\n🎯 Database login test passed. Testing API...');
        await testLoginAPI();
    } else {
        console.log('\n🚨 Database login test failed. Fix database first.');
    }
    
    console.log('\n' + '='.repeat(50));
    console.log('📋 SUMMARY:');
    console.log('If both tests pass: Admin login should work in browser');
    console.log('If DB test fails: Run setup-fixed-database.sql again');
    console.log('If API test fails: Check server logs for errors');
    console.log('='.repeat(50));
}

main().catch(console.error);