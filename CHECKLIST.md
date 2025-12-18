# ✅ Pre-Deployment Checklist

## AWS S3 Setup
- [ ] Created S3 bucket in desired region
- [ ] Bucket name added to `.env`
- [ ] Bucket CORS configured (if needed for direct uploads)
- [ ] Created IAM user for application
- [ ] IAM user has S3 access permissions
- [ ] Access Key ID obtained and added to `.env`
- [ ] Secret Access Key obtained and added to `.env`
- [ ] Tested S3 connection (run setup script)

## Database Configuration
- [ ] PostgreSQL database running
- [ ] `DATABASE_URL` added to `.env`
- [ ] Database connection tested
- [ ] Ran `npx prisma generate`
- [ ] Ran `npx prisma migrate dev` (or `migrate deploy` for production)
- [ ] Verified new tables created:
  - [ ] `seeder_jobs`
  - [ ] `processed_records`
  - [ ] `validated_nin_cache`

## Application Setup
- [ ] Cloned/updated repository
- [ ] Ran `npm install`
- [ ] Created `.env` from `.env.example`
- [ ] All required env variables configured
- [ ] Application builds successfully (`npm run build`)
- [ ] Application starts successfully (`npm start` or `npm run dev`)

## Testing
- [ ] Accessed application at http://localhost:3005
- [ ] Dashboard loads successfully
- [ ] Database stats display correctly
- [ ] Can select and upload a CSV file
- [ ] File uploads to S3 successfully
- [ ] Job created in database
- [ ] Can start seeding job
- [ ] Progress updates in real-time
- [ ] Can pause job
- [ ] Can resume job
- [ ] Completed job shows correct statistics
- [ ] Can delete completed job

## Security Review
- [ ] `.env` file in `.gitignore`
- [ ] AWS credentials not committed to repo
- [ ] S3 bucket not publicly accessible
- [ ] IAM user has minimal required permissions
- [ ] Database credentials secured
- [ ] Application endpoints authenticated (if required)

## Production Deployment
- [ ] Chose deployment platform (Vercel, AWS, Docker, etc.)
- [ ] Environment variables configured on platform
- [ ] Database accessible from production
- [ ] S3 bucket accessible from production
- [ ] Application deployed successfully
- [ ] Production URL accessible
- [ ] Uploaded test CSV in production
- [ ] Verified seeding works in production
- [ ] Monitored first production job to completion

## Monitoring & Maintenance
- [ ] Set up error monitoring (Sentry, etc.)
- [ ] Configured log aggregation
- [ ] Set up database backups
- [ ] S3 bucket versioning enabled
- [ ] AWS cost alerts configured
- [ ] Documentation reviewed by team
- [ ] Access credentials stored securely (password manager)

## Documentation
- [ ] Team trained on new upload workflow
- [ ] [DEPLOYMENT.md](./DEPLOYMENT.md) reviewed
- [ ] [README-CLOUD.md](./README-CLOUD.md) reviewed
- [ ] [MIGRATION-SUMMARY.md](./MIGRATION-SUMMARY.md) reviewed

---

## Quick Test Commands

```bash
# Test database connection
npx prisma db pull

# Test AWS connection
aws s3 ls s3://your-bucket-name --region us-east-1

# Check environment variables
cat .env | grep -v "^#" | grep -v "^$"

# Test build
npm run build

# Test production start
npm start

# Check Prisma client
npx prisma studio
```

## Rollback Plan

If issues occur:

1. **Revert to local version:**
   ```bash
   mv app/page.tsx app/page-cloud.tsx
   mv app/page-local.tsx.bak app/page.tsx
   ```

2. **Database rollback:**
   ```bash
   npx prisma migrate reset
   ```

3. **Remove AWS dependency:**
   - Comment out S3 imports
   - Use local file reading

## Support Contacts

- AWS Support: https://console.aws.amazon.com/support/
- Prisma Discord: https://discord.gg/prisma
- Next.js GitHub: https://github.com/vercel/next.js/issues

---

**Complete this checklist before deploying to production!** ✅
