#!/bin/bash

# MongoDB Installation Script for Pop!_OS 22.04 / Ubuntu 22.04
# This script will install MongoDB Community Edition 7.0

set -e

echo "========================================="
echo "MongoDB Installation for Pop!_OS 22.04"
echo "========================================="
echo ""

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
   echo "Please do not run as root. Run as your regular user."
   exit 1
fi

echo "Step 1: Importing MongoDB public GPG key..."
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
   sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor

echo "✓ GPG key imported"
echo ""

echo "Step 2: Adding MongoDB repository..."
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | \
   sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list

echo "✓ Repository added"
echo ""

echo "Step 3: Updating package list..."
sudo apt-get update

echo "✓ Package list updated"
echo ""

echo "Step 4: Installing MongoDB..."
sudo apt-get install -y mongodb-org

echo "✓ MongoDB installed"
echo ""

echo "Step 5: Starting MongoDB service..."
sudo systemctl start mongod

echo "✓ MongoDB started"
echo ""

echo "Step 6: Enabling MongoDB to start on boot..."
sudo systemctl enable mongod

echo "✓ MongoDB enabled on boot"
echo ""

echo "Step 7: Checking MongoDB status..."
sudo systemctl status mongod --no-pager

echo ""
echo "========================================="
echo "MongoDB Installation Complete!"
echo "========================================="
echo ""
echo "MongoDB is now running on: mongodb://localhost:27017"
echo ""
echo "Next steps:"
echo "1. Test connection: mongosh"
echo "2. Seed database: cd backend && node scripts/seed.js"
echo "3. Start backend: npm start"
echo ""
