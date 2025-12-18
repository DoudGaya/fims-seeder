# Production Deployment Guide - FIMS Seeder with AWS S3

## 🚀 Overview

This seeder application is now **production-ready** with cloud storage (AWS S3) and database-backed job tracking. It no longer relies on local filesystem which makes it compatible with serverless/PaaS platforms like Vercel, AWS, Azure, etc.

## ✨ Key Features

- ☁️ **Cloud Storage**: Files uploaded to AWS S3 for persistent, scalable storage
- 📊 **Database Tracking**: All job progress tracked in PostgreSQL database
- ⏸️ **Resume Capability**: Pause and resume seeding jobs at any time
- 🔄 **Multi-Instance Safe**: Can run across multiple server instances
- 📈 **Real-time Progress**: Live progress tracking for all jobs
- 🛡️ **Error Resilience**: Automatic checkpoint saving and error recovery

## 🔧 Setup Instructions

### 1. AWS S3 Setup

#### Create S3 Bucket
```bash
# Using AWS CLI
aws s3 mb s3://your-fims-seeder-bucket --region us-east-1

# Set CORS policy (create cors.json)
{
  "CORSRules": [
    {
      "AllowedOrigins": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
      "AllowedHeaders": ["*"],
      "MaxAgeSeconds": 3000
    }
  ]
}

aws s3api put-bucket-cors --bucket your-fims-seeder-bucket --cors-configuration file://cors.json
```

#### Create IAM User with S3 Access
1. Go to AWS IAM Console
2. Create new user: `fims-seeder-app`
3. Attach policy: `AmazonS3FullAccess` (or create custom limited policy)
4. Generate Access Keys
5. Save: **Access Key ID** and **Secret Access Key**

**Recommended Custom IAM Policy (Minimal Permissions):**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::your-fims-seeder-bucket",
        "arn:aws:s3:::your-fims-seeder-bucket/*"
      ]
    }
  ]
}
```

### 2. Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:
```env
# Database
DATABASE_URL="postgresql://user:password@host:5432/database"

# AWS S3
AWS_REGION="us-east-1"
AWS_ACCESS_KEY_ID="AKIAIOSFODNN7EXAMPLE"
AWS_SECRET_ACCESS_KEY="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
AWS_S3_BUCKET_NAME="your-fims-seeder-bucket"

# Optional
BATCH_SIZE=50
```

### 3. Database Migration

Run Prisma migrations to create new tables:

```bash
# Create migration
npx prisma migrate dev --name add_seeder_job_tracking

# Or in production
npx prisma migrate deploy
```

New tables created:
- `seeder_jobs` - Job metadata and progress
- `processed_records` - Individual record processing status
- `validated_nin_cache` - Cached NIN validation results

### 4. Build and Deploy

```bash
# Install dependencies
npm install

# Build for production
npm run build

# Start production server
npm start
```

## 📤 Deployment Platforms

### Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables
vercel env add AWS_REGION
vercel env add AWS_ACCESS_KEY_ID
vercel env add AWS_SECRET_ACCESS_KEY
vercel env add AWS_S3_BUCKET_NAME
vercel env add DATABASE_URL
```

### AWS Elastic Beanstalk
```bash
# Create .ebextensions/environment.config
option_settings:
  aws:elasticbeanstalk:application:environment:
    AWS_REGION: us-east-1
    AWS_S3_BUCKET_NAME: your-bucket

# Deploy
eb init
eb create production
eb deploy
```

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npx prisma generate
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

```bash
docker build -t fims-seeder .
docker run -p 3000:3000 --env-file .env fims-seeder
```

## 🎯 Usage Workflow

### 1. Upload CSV File
- Navigate to the dashboard
- Click "Choose File" and select your CSV file
- File uploads to S3 automatically
- Job is created in database with "pending" status

### 2. Start Seeding
- Click "▶️ Start" on any pending job
- Seeding begins in background
- Real-time progress updates every 3 seconds
- All progress saved to database

### 3. Pause/Resume
- Click "⏸️ Pause" to stop processing
- Job status changes to "paused"
- Click "▶️ Resume" to continue from last checkpoint

### 4. Monitor Progress
- View real-time statistics
- See processed, validated, seeded, error counts
- Progress bar shows completion percentage

### 5. Handle Errors
- Failed validations tracked per record
- View error messages in job details
- Re-process failed records if needed

## 📊 API Endpoints

### Upload File
```http
POST /api/upload
Content-Type: multipart/form-data

file: [CSV file]
```

### Start/Pause/Delete Job
```http
POST /api/seeder
Content-Type: application/json

{
  "action": "start|pause|delete",
  "jobId": "job-id-here"
}
```

### Get Job Status
```http
GET /api/seeder
GET /api/seeder?jobId=specific-job-id
```

### Get Database Stats
```http
GET /api/stats
```

## 🔍 Monitoring

### Check Logs
```bash
# Production logs (Next.js)
npm start | tee seeder.log

# View job details in database
psql $DATABASE_URL -c "SELECT * FROM seeder_jobs ORDER BY created_at DESC LIMIT 10;"

# View processed records
psql $DATABASE_URL -c "SELECT status, COUNT(*) FROM processed_records GROUP BY status;"
```

### S3 Storage Check
```bash
# List uploaded files
aws s3 ls s3://your-fims-seeder-bucket/seeder-uploads/

# Check file size
aws s3 ls s3://your-fims-seeder-bucket/seeder-uploads/ --recursive --human-readable --summarize
```

## 🛠️ Troubleshooting

### Issue: "Upload failed"
- Check AWS credentials in `.env`
- Verify S3 bucket exists and is accessible
- Check IAM permissions

### Issue: "Job stuck in processing"
- Check database connection
- Review application logs
- Manually update job status:
  ```sql
  UPDATE seeder_jobs SET status = 'paused' WHERE id = 'job-id';
  ```

### Issue: "NIN validation errors"
- Verify NIN validation API is accessible
- Check API key and endpoint
- Review `validated_nin_cache` table for error patterns

### Issue: "Database connection errors"
- Check `DATABASE_URL` format
- Verify database is running
- Check network/firewall rules

## 🔐 Security Best Practices

1. **Never commit `.env` file** - Added to `.gitignore`
2. **Rotate AWS keys regularly** - Every 90 days minimum
3. **Use IAM roles** - When deploying to AWS (EC2, ECS, Lambda)
4. **Enable S3 bucket versioning** - For file recovery
5. **Encrypt sensitive data** - Enable S3 encryption at rest
6. **Restrict API access** - Add authentication to seeder endpoints
7. **Monitor S3 costs** - Set up billing alerts

## 📈 Performance Optimization

### Batch Size Tuning
```env
# Smaller batches = More frequent checkpoints
BATCH_SIZE=25

# Larger batches = Faster processing (less I/O)
BATCH_SIZE=100
```

### Database Connection Pooling
```typescript
// prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  connection_limit = 10
  pool_timeout = 20
}
```

### S3 Transfer Acceleration
Enable in AWS Console for faster uploads from distant regions.

## 📝 Migration from Local to Cloud

If you were using the local filesystem version:

1. Existing CSV files need to be uploaded through the new UI
2. Old checkpoint files (`data/checkpoint.json`) are obsolete
3. Old validated cache (`data/validated_nins.json`) can be imported:
   ```bash
   # Script to import old cache (if needed)
   node scripts/import-old-cache.js
   ```

## 🎓 Cost Estimation

### AWS S3 Costs (us-east-1)
- Storage: $0.023 per GB/month
- PUT requests: $0.005 per 1,000 requests
- GET requests: $0.0004 per 1,000 requests

**Example:**
- 100 CSV files × 10MB each = 1GB storage = **$0.023/month**
- 100 uploads + 10,000 reads = **~$0.01**
- **Total: ~$0.03/month**

Extremely cost-effective for most use cases!

## 📞 Support

For issues or questions:
1. Check this documentation
2. Review application logs
3. Check database for job status
4. Verify AWS S3 console for file uploads

---

**🎉 You're all set! Upload your CSV files and start seeding!**
