// Simple test to check if Supabase is reachable
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

console.log('🔍 Testing Supabase connection...');
console.log('URL:', supabaseUrl);
console.log('Key length:', supabaseKey ? supabaseKey.length : 0);

if (!supabaseUrl || !supabaseKey || 
    supabaseUrl.includes('your-project-ref') || 
    supabaseKey.includes('your-anon-key')) {
    console.log('❌ Still using placeholder values in .env file');
    console.log('Please update SUPABASE_URL and SUPABASE_ANON_KEY with real values');
    process.exit(1);
}

// Test basic HTTP connectivity
async function testHttp() {
    try {
        console.log('🌐 Testing HTTP connectivity...');
        
        const testUrl = `${supabaseUrl}/rest/v1/`;
        console.log('Trying:', testUrl);
        
        const response = await fetch(testUrl, {
            method: 'GET',
            headers: {
                'apikey': supabaseKey,
                'Authorization': `Bearer ${supabaseKey}`,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('Response status:', response.status);
        console.log('Response headers:', Object.fromEntries(response.headers.entries()));
        
        if (response.status === 200 || response.status === 400) {
            console.log('✅ Supabase is reachable!');
            return true;
        } else {
            console.log('❌ Unexpected response:', response.statusText);
            return false;
        }
        
    } catch (error) {
        console.log('❌ HTTP Error:', error.message);
        return false;
    }
}

testHttp().then(success => {
    if (success) {
        console.log('🎉 Connection test passed!');
        console.log('Now you need to:');
        console.log('1. Run setup-complete-database.sql in Supabase SQL Editor');
        console.log('2. Start your app: npm run dev');
    } else {
        console.log('🚨 Connection failed. Check your credentials.');
    }
}).catch(err => {
    console.log('💥 Error:', err.message);
});