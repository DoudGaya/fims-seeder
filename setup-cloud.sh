#!/bin/bash

# FIMS Seeder Cloud Setup Script
# This script helps you set up the cloud-based seeder

set -e

echo "🚀 FIMS Seeder Cloud Setup"
echo "=========================="
echo ""

# Check if .env exists
if [ -f .env ]; then
    echo "⚠️  .env file already exists. Do you want to overwrite it? (y/N)"
    read -r response
    if [[ ! "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
        echo "Skipping .env creation"
    else
        cp .env.example .env
        echo "✅ Created .env from template"
    fi
else
    cp .env.example .env
    echo "✅ Created .env from template"
fi

echo ""
echo "📝 Please configure your .env file with:"
echo "   - DATABASE_URL"
echo "   - AWS_REGION"
echo "   - AWS_ACCESS_KEY_ID"
echo "   - AWS_SECRET_ACCESS_KEY"
echo "   - AWS_S3_BUCKET_NAME"
echo ""
echo "Press Enter when done configuring .env..."
read

# Check if AWS credentials are set
if ! grep -q "AWS_ACCESS_KEY_ID=\"your-aws" .env; then
    echo "✅ AWS credentials configured"
else
    echo "❌ Please configure AWS credentials in .env"
    exit 1
fi

# Install dependencies
echo ""
echo "📦 Installing dependencies..."
npm install

# Generate Prisma client
echo ""
echo "🔨 Generating Prisma client..."
npx prisma generate

# Run migrations
echo ""
echo "🗄️  Running database migrations..."
echo "⚠️  This will modify your database schema."
echo "Do you want to continue? (y/N)"
read -r response
if [[ "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
    npx prisma migrate dev --name add_seeder_job_tracking
    echo "✅ Database migrations completed"
else
    echo "⏭️  Skipped database migrations"
    echo "   Run manually: npx prisma migrate dev"
fi

# Test S3 connection
echo ""
echo "🧪 Testing AWS S3 connection..."
cat > test-s3.js << 'EOF'
const { S3Client, ListBucketsCommand } = require('@aws-sdk/client-s3');
require('dotenv').config();

async function testS3() {
  const client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  try {
    await client.send(new ListBucketsCommand({}));
    console.log('✅ AWS S3 connection successful!');
    process.exit(0);
  } catch (error) {
    console.error('❌ AWS S3 connection failed:', error.message);
    process.exit(1);
  }
}

testS3();
EOF

node test-s3.js
rm test-s3.js

echo ""
echo "✨ Setup Complete!"
echo ""
echo "🎯 Next Steps:"
echo "   1. Start the development server: npm run dev"
echo "   2. Open http://localhost:3005"
echo "   3. Upload a CSV file to test"
echo ""
echo "📚 For deployment instructions, see DEPLOYMENT.md"
echo ""
