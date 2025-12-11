#!/usr/bin/env node

/**
 * Database setup and migration script
 * This script will create the database tables and run initial setup
 */

const { exec } = require('child_process');
const path = require('path');

console.log('🚀 Setting up ENS Social Network Database...\n');

// Function to run command and return promise
function runCommand(command, description) {
  return new Promise((resolve, reject) => {
    console.log(`📋 ${description}...`);
    console.log(`💻 Running: ${command}\n`);
    
    exec(command, { cwd: path.join(__dirname, '..') }, (error, stdout, stderr) => {
      if (error) {
        console.error(`❌ Error: ${error.message}`);
        reject(error);
        return;
      }
      
      if (stderr) {
        console.warn(`⚠️  Warning: ${stderr}`);
      }
      
      if (stdout) {
        console.log(`✅ ${stdout}`);
      }
      
      console.log(`✅ ${description} completed\n`);
      resolve(stdout);
    });
  });
}

async function setupDatabase() {
  try {
    // Generate Prisma client
    await runCommand('npx prisma generate', 'Generating Prisma client');
    
    // Push schema to database (creates tables if they don't exist)
    await runCommand('npx prisma db push', 'Creating database tables');
    
    console.log('🎉 Database setup completed successfully!');
    console.log('\n📝 Next steps:');
    console.log('1. Make sure your DATABASE_URL in .env is correct');
    console.log('2. Start your Next.js application: npm run dev');
    console.log('3. Test the database connection by visiting: http://localhost:3000/api/health');
    
  } catch (error) {
    console.error('\n💥 Database setup failed:', error.message);
    console.log('\n🔧 Troubleshooting:');
    console.log('1. Check your DATABASE_URL in .env file');
    console.log('2. Make sure PostgreSQL is running and accessible');
    console.log('3. Verify database credentials and permissions');
    process.exit(1);
  }
}

// Run the setup
setupDatabase();