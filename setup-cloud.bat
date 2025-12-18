@echo off
REM FIMS Seeder Cloud Setup Script for Windows
REM This script helps you set up the cloud-based seeder

echo.
echo 🚀 FIMS Seeder Cloud Setup
echo ==========================
echo.

REM Check if .env exists
if exist .env (
    echo ⚠️  .env file already exists. Do you want to overwrite it? (y/N)
    set /p response=
    if /i "%response%"=="y" (
        copy .env.example .env
        echo ✅ Created .env from template
    ) else (
        echo Skipping .env creation
    )
) else (
    copy .env.example .env
    echo ✅ Created .env from template
)

echo.
echo 📝 Please configure your .env file with:
echo    - DATABASE_URL
echo    - AWS_REGION
echo    - AWS_ACCESS_KEY_ID
echo    - AWS_SECRET_ACCESS_KEY
echo    - AWS_S3_BUCKET_NAME
echo.
echo Press Enter when done configuring .env...
pause > nul

REM Install dependencies
echo.
echo 📦 Installing dependencies...
call npm install

REM Generate Prisma client
echo.
echo 🔨 Generating Prisma client...
call npx prisma generate

REM Run migrations
echo.
echo 🗄️  Running database migrations...
echo ⚠️  This will modify your database schema.
echo Do you want to continue? (y/N)
set /p response=
if /i "%response%"=="y" (
    call npx prisma migrate dev --name add_seeder_job_tracking
    echo ✅ Database migrations completed
) else (
    echo ⏭️  Skipped database migrations
    echo    Run manually: npx prisma migrate dev
)

echo.
echo ✨ Setup Complete!
echo.
echo 🎯 Next Steps:
echo    1. Start the development server: npm run dev
echo    2. Open http://localhost:3005
echo    3. Upload a CSV file to test
echo.
echo 📚 For deployment instructions, see DEPLOYMENT.md
echo.
pause
