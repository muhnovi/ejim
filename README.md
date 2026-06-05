# Jimpitan App

## Overview
Here's thecorrected README.md reflecting your project's actual structure:

# Jimpitan App

Jimpitan is an Expo-based mobile application built with TypeScript for managing community contributions and reports.

## Project Structure
- **app/**: Contains application screens and navigation components
  - `index.tsx`: Main entry point
  - `rekap-detail.tsx`: Detailed reports view
  - `scanner.tsx`: QR/barcode scanner implementation
  - `setup-desa.tsx`: Village setup interface
  - `_layout.tsx`: Root navigation layout
- **assets/**: Static resources (images, fonts, icons)
- **constants/**: Application-wide constants (e.g., color definitions)
- **services/**: API and backend integrations
  - `auth-service.ts`: Authentication handling
  - `database.ts`: Database operations
  - `firebase.ts`: Firebase configuration
  - `storage.ts`: File storage management
  - `village.ts`: Village-related services
  - `seed-data.html`: Template data structures
  - `seed-users.html`: User template data
- **hooks/**: Custom React hooks
  - `useAuth.ts`: Authentication state management
  - `useFonts.ts`: Font loading optimization
- **utils/**: Utility functions
  - `auth.ts`: Authentication utilities
  - `qrPdf.ts`: QR code generation for reports
  - `shareReport.ts`: Report sharing implementation
- **android/**: Android-specific configuration files
- **eas-hooks/**: Expo Application Services hooks
- **.env**: Application environment variables
- **.env.preview**: Preview environment configuration
- **app.json**: Expo application metadata
- **eas.json**: Deployment configuration
- **eslint.config.js**: Code quality configuration
- **google-services.json**: Firebase Android credentials
- **metro.config.js**: Bundler configuration
- **package.json**: Project dependencies and scripts
- **package-lock.json**: Dependency version locking
- **tsconfig.json**: TypeScript compiler settings

## Getting Started
1. Clone the repository
2. Install dependencies: `npm install`
3. Configure environment variables (copy `.env.example` to `.env`)

## Running the App
```bash
# Start development server
npm start

# Run on specific platforms
npm run android  # Android emulator/device
npm run ios      # iOS simulator/device
npm run web      # Web browser
```

## Technologies Used
- Expo framework for React Native development
- TypeScript for type safety
- Firebase for backend services
- React Navigation for routing
- React Native components for UI

## Contributing
1. Fork repository
2. Create feature branch (`git checkout -b feature/feature-name`)
3. Commit changes
4. Push to branch
5. Open pull request

This structure follows standard React Native/Expo conventions while reflecting your specific implementation. The README now accurately documents your project's organization and key components.
