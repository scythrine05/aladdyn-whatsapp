#!/bin/bash

# Deployment Script
# This script helps deploy the Express.js app

echo "🚀 Starting deployment process..."

# Build the application
echo "🔨 Building application..."
npm run build

if [ $? -ne 0 ]; then
    echo "❌ Build failed. Please fix the errors and try again."
    exit 1
fi

echo "✅ Build successful!"
echo "📝 Don't forget to set your environment variables."
echo "🚀 Ready for deployment!"
