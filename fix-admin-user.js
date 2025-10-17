// Fix admin user - check tables and create admin with correct password
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');

require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

console.log('🔧 FIXING ADMIN USER AUTHENTICATION');
console.log('=====================================');

if (!supabaseUrl || !supabaseKey) {
    console.log('❌ Missing Supabase credentials in .env file');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkAndFixAdmin() {
    try {
        console.log('📊 Checking if users table exists...');
        
        // Check if users table exists
        const { data: tables, error: tableError } = await supabase
            .from('information_schema.tables')
            .select('table_name')
            .eq('table_schema', 'public')
            .eq('table_name', 'users');
            
        if (tableError) {
            console.log('❌ Error checking tables:', tableError.message);
            console.log('🔧 You need to run setup-complete-database.sql first!');
            return false;
        }
        
        if (!tables || tables.length === 0) {
            console.log('❌ Users table does not exist!');
            console.log('🔧 Run setup-complete-database.sql in Supabase SQL Editor first');
            return false;
        }
        
        console.log('✅ Users table exists');
        
        // Check if admin user exists
        console.log('👤 Checking for admin user...');
        const { data: users, error: userError } = await supabase
            .from('users')
            .select('*')
            .eq('username', 'admin');
            
        if (userError) {
            console.log('❌ Error checking users:', userError.message);
            return false;
        }
        
        if (!users || users.length === 0) {
            console.log('❌ Admin user does not exist!');
            console.log('🔧 Creating admin user...');
            
            // Create admin user with correct password hash
            const passwordHash = await bcrypt.hash('admin', 10);
            console.log('🔑 Generated password hash for "admin"');
            
            const { data: newUser, error: createError } = await supabase
                .from('users')
                .insert([{
                    username: 'admin',
                    email: 'admin@hubliconnect.com',
                    password_hash: passwordHash,
                    role: 'admin',
                    email_verified: true,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                }])
                .select();
                
            if (createError) {
                console.log('❌ Error creating admin user:', createError.message);
                return false;
            }
            
            console.log('✅ Admin user created successfully!');
            return true;
        }
        
        console.log('👤 Admin user exists, checking password...');
        console.log('User details:', {
            username: users[0].username,
            email: users[0].email,
            role: users[0].role,
            email_verified: users[0].email_verified,
            has_password_hash: !!users[0].password_hash
        });
        
        // Test if password hash is correct
        const isValidPassword = await bcrypt.compare('admin', users[0].password_hash);
        
        if (!isValidPassword) {
            console.log('❌ Admin password hash is incorrect!');
            console.log('🔧 Updating admin password...');
            
            const newPasswordHash = await bcrypt.hash('admin', 10);
            
            const { error: updateError } = await supabase
                .from('users')
                .update({ 
                    password_hash: newPasswordHash,
                    updated_at: new Date().toISOString()
                })
                .eq('username', 'admin');
                
            if (updateError) {
                console.log('❌ Error updating password:', updateError.message);
                return false;
            }
            
            console.log('✅ Admin password updated successfully!');
        } else {
            console.log('✅ Admin password is correct!');
        }
        
        return true;
        
    } catch (error) {
        console.log('💥 Unexpected error:', error.message);
        return false;
    }
}

async function testLogin() {
    console.log('\n🧪 Testing login with admin/admin...');
    
    try {
        // Get admin user
        const { data: user, error: getUserError } = await supabase
            .from('users')
            .select('*')
            .eq('username', 'admin')
            .single();
            
        if (getUserError || !user) {
            console.log('❌ Cannot find admin user');
            return false;
        }
        
        // Test password
        const isValidPassword = await bcrypt.compare('admin', user.password_hash);
        
        if (isValidPassword) {
            console.log('✅ Login test passed! admin/admin should work now.');
            return true;
        } else {
            console.log('❌ Login test failed! Password still incorrect.');
            return false;
        }
        
    } catch (error) {
        console.log('❌ Login test error:', error.message);
        return false;
    }
}

// Main execution
async function main() {
    const fixed = await checkAndFixAdmin();
    
    if (fixed) {
        const loginWorks = await testLogin();
        
        console.log('\n' + '='.repeat(50));
        if (loginWorks) {
            console.log('🎉 SUCCESS! Admin login is now fixed.');
            console.log('📝 You can now:');
            console.log('   1. Start your app: npm run dev');
            console.log('   2. Go to: http://localhost:3001');
            console.log('   3. Login with: admin / admin');
        } else {
            console.log('🚨 FAILED! Admin login still not working.');
            console.log('📝 Try running setup-complete-database.sql again');
        }
        console.log('='.repeat(50));
    }
}

main().catch(console.error);