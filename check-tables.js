// Check if database tables exist and have data
const { createClient } = require('@supabase/supabase-js');

require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

console.log('🔍 CHECKING DATABASE TABLES');
console.log('===========================');
console.log('URL:', supabaseUrl);
console.log('Using service role key:', !!process.env.SUPABASE_SERVICE_ROLE_KEY);

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkTables() {
    const tables = ['users', 'technicians', 'technician_requests', 'reviews'];
    
    for (const tableName of tables) {
        try {
            console.log(`\n📊 Checking ${tableName} table...`);
            
            const { data, error, count } = await supabase
                .from(tableName)
                .select('*', { count: 'exact', head: true });
                
            if (error) {
                console.log(`❌ ${tableName}: ${error.message}`);
                if (error.message.includes('does not exist')) {
                    console.log('   → Table does not exist! Need to run SQL setup.');
                }
            } else {
                console.log(`✅ ${tableName}: ${count} records`);
            }
            
        } catch (err) {
            console.log(`💥 ${tableName}: ${err.message}`);
        }
    }
}

async function testSpecificQueries() {
    console.log('\n🧪 TESTING SPECIFIC QUERIES');
    console.log('===========================');
    
    // Test technicians query
    try {
        console.log('Testing technicians query...');
        const { data: techs, error } = await supabase
            .from('technicians')
            .select('*')
            .limit(5);
            
        if (error) {
            console.log('❌ Technicians query failed:', error.message);
        } else {
            console.log(`✅ Technicians query: ${techs ? techs.length : 0} results`);
            if (techs && techs.length > 0) {
                console.log('   Sample:', techs[0].name, '-', techs[0].service);
            }
        }
    } catch (err) {
        console.log('💥 Technicians query error:', err.message);
    }
    
    // Test admin user
    try {
        console.log('Testing admin user query...');
        const { data: admin, error } = await supabase
            .from('users')
            .select('*')
            .eq('username', 'admin')
            .single();
            
        if (error) {
            console.log('❌ Admin user query failed:', error.message);
        } else {
            console.log('✅ Admin user found:', admin ? admin.email : 'none');
        }
    } catch (err) {
        console.log('💥 Admin user query error:', err.message);
    }
}

async function main() {
    await checkTables();
    await testSpecificQueries();
    
    console.log('\n' + '='.repeat(50));
    console.log('💡 DIAGNOSIS:');
    console.log('If you see "does not exist" errors above:');
    console.log('  → Run setup-fixed-database.sql in Supabase SQL Editor');
    console.log('');
    console.log('If tables exist but 0 records:');
    console.log('  → The SQL setup ran but data insertion failed');
    console.log('');
    console.log('If everything shows ✅:');
    console.log('  → Database is fine, check server startup logs');
    console.log('='.repeat(50));
}

main().catch(console.error);