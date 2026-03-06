#!/bin/bash

# VPS Configuration
VPS_HOST="103.57.221.165"
VPS_PORT="24700"
VPS_USER="root"
VPS_PATH="/root/spin"

echo "Deploying to VPS..."

# Build the Next.js application
echo "Building Next.js app..."
npm run build

# Sync .next directory to VPS
echo "Syncing files to VPS..."
rsync -avzP -e "ssh -p $VPS_PORT" .next/ "$VPS_USER@$VPS_HOST:$VPS_PATH/.next/"

echo "Deployment completed!"
