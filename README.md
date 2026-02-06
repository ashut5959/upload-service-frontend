# Upload Client

A modern, production-ready file upload client built with React, TypeScript, Vite, and featuring resumable chunked uploads with robust error handling.

## Features

- ✅ **Chunked Uploads** - Large files split into manageable chunks
- ✅ **Resumable Uploads** - Pause and resume uploads with automatic retry
- ✅ **Progress Tracking** - Real-time upload progress with speed and ETA
- ✅ **Network Awareness** - Adapts to network quality (3G/4G/WiFi)
- ✅ **Offline Support** - Automatic pause/resume on network changes
- ✅ **Drag & Drop** - Intuitive file upload interface
- ✅ **Multi-file Support** - Upload multiple files concurrently
- ✅ **Persistent State** - Upload state saved in IndexedDB

## Tech Stack

- **Framework**: React 19 + TypeScript
- **Build Tool**: Vite
- **Package Manager**: Bun
- **Routing**: TanStack Router
- **State Management**: TanStack Query
- **UI Components**: Radix UI + Tailwind CSS
- **Code Quality**: ESLint + Husky pre-commit hooks

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) >= 1.0
- Node.js >= 18 (optional, Bun is recommended)

### Installation

```bash
bun install
```

### Development

```bash
bun run dev
```

The app will be available at `http://localhost:5173`

### Build

```bash
bun run build
```

### Lint

```bash
bun run lint
```

## Docker Deployment

### Build Docker Image

```bash
docker build -t upload-client .
```

### Run with Docker

```bash
docker run -p 3000:80 upload-client
```

The app will be available at `http://localhost:3000`

### Using Docker Compose

```bash
docker-compose up -d
```

Stop the containers:

```bash
docker-compose down
```

### Environment Variables

Create a `.env` file for environment-specific configuration:

```env
VITE_API_BASE=http://localhost:3001
```

## Project Structure

```
upload-client/
├── src/
│   ├── components/
│   │   ├── uploader/          # Upload UI components & hooks
│   │   ├── ui/                # Reusable UI components
│   │   └── layout/            # Layout components
│   ├── sdk/                   # Upload SDK (framework-agnostic)
│   │   ├── uploader.ts        # Core uploader class
│   │   ├── storage.ts         # IndexedDB persistence
│   │   ├── http.ts            # HTTP utilities
│   │   └── type.ts            # TypeScript types
│   ├── hooks/                 # React hooks
│   └── router/                # Route definitions
├── Dockerfile                 # Production Docker build
├── docker-compose.yml         # Docker Compose config
├── nginx.conf                 # Nginx configuration
└── .husky/                    # Git hooks (lint on commit)
```

## Architecture

The upload client uses a **chunked multipart upload** strategy:

1. File is split into chunks (default 5MB)
2. Each chunk is uploaded with retry logic
3. Progress is tracked per-chunk and overall
4. Upload state is persisted to IndexedDB
5. Uploads can be paused/resumed/canceled

## Using the SDK in Other Projects

The core upload logic (`src/sdk/`) is **framework-agnostic** and can be used in:
- Angular applications
- Vue.js applications
- Vanilla JavaScript

### Example (Angular)

```typescript
import { Uploader } from 'upload-client-sdk';

const uploader = new Uploader({
  apiBase: 'http://localhost:3001',
  chunkSize: 5 * 1024 * 1024,
  concurrency: 4
});

uploader.uploadFile(file, {
  onProgress: (percent) => console.log(`${percent}%`),
  onComplete: (info) => console.log('Done!', info)
});
```

## Git Hooks

This project uses Husky for pre-commit hooks:
- Runs ESLint on staged files
- Runs TypeScript build to catch type errors

## License

MIT
