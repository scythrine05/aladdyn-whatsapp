#!/bin/bash

echo "🚀 Starting Web Server on port 3050..."
echo "📊 Health check: http://localhost:3050/api/health"
echo "🔐 Auth endpoints: http://localhost:3050/api/auth/*"
echo "📖 API docs: http://localhost:3050/api/docs"
echo ""

# Start the server
npm run dev
