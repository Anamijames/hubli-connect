// test-supabase.js - Run this to test your Supabase connection
const { createClient } = require('@supabase/supabase-js');

// Load environment variables
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

console.log('='.repeat(50));
console.log('🔍 TESTING SUPABASE CONNECTION');
console.log('='.repeat(50));

console.log('📍 Supabase URL:', supabaseUrl);
console.log('🔑 Anon Key:', supabaseKey ? `${supabaseKey.substring(0, 20)}...` : 'Missing');

// Check if still using placeholder values
if (!supabaseUrl || !supabaseKey || 
    supabaseUrl.includes('your-project-ref') || 
    supabaseKey.includes('your-anon-key')) {
    
    console.log('\n❌ ERROR: Still using placeholder values!');
    console.log('\n🔧 TO FIX THIS:');
    console.log('1. Go to https://supabase.com/dashboard');
    console.log('2. Click on your project');
    console.log('3. Go to Settings → API');
    console.log('4. Copy your Project URL and Anon public key');
    console.log('5. Update your .env file with the real values');
    console.log('\n📝 Your .env file should look like:');
    console.log('SUPABASE_URL=https://your-actual-project.supabase.co');
    console.log('SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsI...[your-real-key]');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// Test connection
async function testConnection() {
    try {
        console.log('\n🔍 Testing database connection...');
        
        // Try a simple REST API call to test connectivity
        const response = await fetch(`${supabaseUrl}/rest/v1/`, {
            headers: {
                'apikey': supabaseKey,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            console.log('❌ Connection failed: HTTP', response.status, response.statusText);
            return false;
        }
            
        if (error) {
            console.log('❌ Connection failed:', error.message);
            console.log('🔧 Possible causes:');
            console.log('  - Wrong URL or API key');
            console.log('  - Network/firewall issues');
            console.log('  - Supabase project not active');
            return false;
        }
        
        console.log('✅ Connection successful!');
        
        // Try to check if our tables exist
        const { data: tables, error: tableError } = await supabase
            .from('information_schema.tables')
            .select('table_name')
            .eq('table_schema', 'public')
            .in('table_name', ['users', 'technicians', 'technician_requests', 'reviews']);
            
        if (tableError) {
            console.log('⚠️  Could not check tables:', tableError.message);
        } else {
            const tableNames = tables.map(t => t.table_name);
            console.log('📊 Found tables:', tableNames.length > 0 ? tableNames.join(', ') : 'None');
            
            if (tableNames.length === 0) {
                console.log('🗂️  No application tables found. You need to run the SQL setup:');
                console.log('   1. Go to Supabase → SQL Editor');
                console.log('   2. Run the SQL from setup-complete-database.sql');
            }
        }
        
        return true;
    } catch (err) {
        console.log('❌ Connection error:', err.message);
        console.log('🔧 This usually means:');
        console.log('  - Network connectivity issues');
        console.log('  - Invalid Supabase credentials');
        console.log('  - Firewall blocking the connection');
        return false;
    }
}

console.log('\n⏳ Testing connection...');

testConnection().then(success => {
    console.log('\n' + '='.repeat(50));
    if (success) {
        console.log('🎉 SUCCESS: Supabase connection is working!');
        console.log('📝 Next steps:');
        console.log('   1. Make sure you ran setup-complete-database.sql in Supabase');
        console.log('   2. Run: npm run dev');
        console.log('   3. Open: http://localhost:3001');
    } else {
        console.log('🚨 FAILED: Cannot connect to Supabase');
        console.log('📝 Please:');
        console.log('   1. Double-check your credentials in .env file');
        console.log('   2. Verify your Supabase project is active');
        console.log('   3. Check your network connection');
    }
    console.log('='.repeat(50));
    process.exit(success ? 0 : 1);
}).catch(err => {
    console.log('💥 Unexpected error:', err.message);
    process.exit(1);
});