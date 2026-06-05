#!/bin/bash
echo "⚡ EAS Pre-install Hook"
echo "⚡ Removing package-lock.json..."
rm -f package-lock.json
echo "⚡ Installing with legacy peer deps..."
npm install --legacy-peer-deps