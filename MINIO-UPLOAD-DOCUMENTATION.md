# MinIO File Upload System Documentation 📁

## Overview

Professional file upload system using MinIO (S3-compatible) with microservices architecture. Supports single and multiple file uploads with validation, automatic filename generation, and public access URLs.

---

## Architecture

### Microservices Structure

```
src/
├── services/
│   └── minioService.ts       # MinIO operations (upload, delete, list)
├── controllers/
│   └── uploadController.ts   # Request handling & validation
├── middleware/
│   └── uploadMiddleware.ts   # Multer configuration & file validation
└── routes/
    └── upload.ts             # API endpoints & Swagger docs
```

### Flow Diagram

```
Client Request → Multer Middleware → Validation → Controller → MinIO Service → MinIO Server
                                                                      ↓
                                                              Generate File URL
                                                                      ↓
                                                              Return Response
```

---

## Features

### ✅ Core Features
- Single file upload
- Multiple files upload (up to 10 files)
- Automatic unique filename generation
- File type validation
- File size validation (100MB max)
- Public read access URLs
- File metadata storage
- File deletion
- File listing with prefix filter
- Health check endpoint

### ✅ Security Features
- MIME type validation
- File size limits
- Sanitized filenames
- Original filename preservation
- Secure S3 credentials

### ✅ Production Features
- Structured logging
- Error handling
- Graceful failures
- Connection health checks
- Swagger documentation

---

## Configuration

### Environment Variables

```bash
# Required
MINIO_ENDPOINT=your-minio-server.com
MINIO_PORT=9000
MINIO_ACCESS_KEY=your-access-key
MINIO_SECRET_KEY=your-secret-key

# Optional
MINIO_USE_SSL=true                    # default: false
MINIO_BUCKET_NAME=uploads             # default: uploads
```

### Add to .env file:

```bash
# MinIO Configuration
MINIO_ENDPOINT=minio.example.com
MINIO_PORT=9000
MINIO_USE_SSL=true
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET_NAME=uploads
```

---

## API Endpoints

### 1. Health Check
```
GET /api/upload/health
```

**Response:**
```json
{
  "success": true,
  "minioConnected": true,
  "timestamp": "2025-10-22T10:30:00.000Z"
}
```

---

### 2. Upload Single File
```
POST /api/upload/single
Content-Type: multipart/form-data
```

**Form Data:**
- Field name: `file`
- Max size: 100MB

**Response:**
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "fileName": "example_1729593000000_a1b2c3d4.pdf",
    "originalName": "example.pdf",
    "fileUrl": "https://minio.example.com/uploads/example_1729593000000_a1b2c3d4.pdf",
    "fileSize": 524288,
    "mimeType": "application/pdf",
    "bucket": "uploads",
    "etag": "d41d8cd98f00b204e9800998ecf8427e",
    "uploadedAt": "2025-10-22T10:30:00.000Z"
  }
}
```

---

### 3. Upload Multiple Files
```
POST /api/upload/multiple
Content-Type: multipart/form-data
```

**Form Data:**
- Field name: `files` (array)
- Max files: 10
- Max size per file: 100MB

**Response:**
```json
{
  "success": true,
  "message": "3 files uploaded successfully",
  "data": {
    "files": [
      {
        "fileName": "image1_1729593000000_a1b2c3d4.jpg",
        "originalName": "image1.jpg",
        "fileUrl": "https://minio.example.com/uploads/image1_1729593000000_a1b2c3d4.jpg",
        "fileSize": 204800,
        "mimeType": "image/jpeg",
        "bucket": "uploads",
        "uploadedAt": "2025-10-22T10:30:00.000Z"
      }
    ],
    "count": 3,
    "totalSize": 882688
  }
}
```

---

### 4. List Files
```
GET /api/upload/list
GET /api/upload/list?prefix=image
```

**Response:**
```json
{
  "success": true,
  "count": 5,
  "data": [
    {
      "fileName": "example_1729593000000_a1b2c3d4.pdf",
      "size": 524288,
      "lastModified": "2025-10-22T10:30:00.000Z",
      "etag": "d41d8cd98f00b204e9800998ecf8427e"
    }
  ]
}
```

---

### 5. Get File Info
```
GET /api/upload/info/:fileName
```

**Response:**
```json
{
  "success": true,
  "data": {
    "fileName": "example_1729593000000_a1b2c3d4.pdf",
    "size": 524288,
    "etag": "d41d8cd98f00b204e9800998ecf8427e",
    "lastModified": "2025-10-22T10:30:00.000Z",
    "metaData": {
      "content-type": "application/pdf",
      "x-amz-meta-original-name": "example.pdf"
    }
  }
}
```

---

### 6. Delete File
```
DELETE /api/upload/:fileName
```

**Response:**
```json
{
  "success": true,
  "message": "File deleted successfully",
  "fileName": "example_1729593000000_a1b2c3d4.pdf"
}
```

---

## Allowed File Types

### Images
- `image/jpeg`, `image/jpg`, `image/png`
- `image/gif`, `image/webp`, `image/svg+xml`

### Documents
- `application/pdf`
- `application/msword` (.doc)
- `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (.docx)
- `application/vnd.ms-excel` (.xls)
- `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (.xlsx)
- `application/vnd.ms-powerpoint` (.ppt)
- `application/vnd.openxmlformats-officedocument.presentationml.presentation` (.pptx)

### Text Files
- `text/plain`, `text/csv`

### Archives
- `application/zip`
- `application/x-rar-compressed`
- `application/x-7z-compressed`

### Media Files
- Videos: `video/mp4`, `video/mpeg`, `video/quicktime`, `video/x-msvideo`, `video/x-ms-wmv`
- Audio: `audio/mpeg`, `audio/wav`, `audio/ogg`

---

## File Naming Convention

### Format
```
{sanitized_name}_{timestamp}_{random_hash}.{extension}
```

### Example
```
Original:  My Document.pdf
Generated: My_Document_1729593000000_a1b2c3d4e5f6g7h8.pdf
```

### Rules
- Original filename sanitized (non-alphanumeric → underscore)
- Timestamp added for uniqueness
- 16-character random hash
- Original extension preserved
- Original filename stored in metadata

---

## Error Handling

### Common Errors

#### 400 Bad Request
```json
{
  "success": false,
  "error": "No file provided. Use 'file' field name."
}
```

#### 400 File Type Not Allowed
```json
{
  "success": false,
  "error": "File type not allowed: application/exe"
}
```

#### 400 File Too Large
```json
{
  "success": false,
  "error": "File too large. Maximum size is 100MB."
}
```

#### 400 Too Many Files
```json
{
  "success": false,
  "error": "Too many files. Maximum is 10 files at once."
}
```

#### 404 File Not Found
```json
{
  "success": false,
  "error": "File not found",
  "message": "The specified key does not exist."
}
```

#### 500 Server Error
```json
{
  "success": false,
  "error": "Failed to upload file",
  "message": "Connection to MinIO failed"
}
```

---

## Usage Examples

### cURL - Single Upload

```bash
curl -X POST http://localhost:3050/api/upload/single \
  -F "file=@/path/to/file.pdf"
```

### cURL - Multiple Upload

```bash
curl -X POST http://localhost:3050/api/upload/multiple \
  -F "files=@/path/to/image1.jpg" \
  -F "files=@/path/to/image2.png" \
  -F "files=@/path/to/document.pdf"
```

### JavaScript/Fetch - Single Upload

```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);

const response = await fetch('http://localhost:3050/api/upload/single', {
  method: 'POST',
  body: formData,
});

const data = await response.json();
console.log('Uploaded:', data.data.fileUrl);
```

### JavaScript/Fetch - Multiple Upload

```javascript
const formData = new FormData();
for (let file of fileInput.files) {
  formData.append('files', file);
}

const response = await fetch('http://localhost:3050/api/upload/multiple', {
  method: 'POST',
  body: formData,
});

const data = await response.json();
console.log('Uploaded:', data.data.count, 'files');
```

### React Example

```jsx
import { useState } from 'react';

function FileUpload() {
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:3050/api/upload/single', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      setResult(data);
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <input type="file" onChange={handleUpload} disabled={uploading} />
      {uploading && <p>Uploading...</p>}
      {result && (
        <div>
          <p>Uploaded: {result.data.originalName}</p>
          <a href={result.data.fileUrl} target="_blank">View File</a>
        </div>
      )}
    </div>
  );
}
```

---

## MinIO Server Setup

### Docker Compose

```yaml
version: '3.8'

services:
  minio:
    image: minio/minio:latest
    ports:
      - "9000:9000"
      - "9001:9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin123
    volumes:
      - minio_data:/data
    command: server /data --console-address ":9001"

volumes:
  minio_data:
```

### Start MinIO

```bash
docker-compose up -d
```

### Access MinIO Console

```
http://localhost:9001
Username: minioadmin
Password: minioadmin123
```

---

## Testing

### Test Health Check

```bash
curl http://localhost:3050/api/upload/health
```

### Test Single Upload

```bash
curl -X POST http://localhost:3050/api/upload/single \
  -F "file=@./test.pdf"
```

### Test Multiple Upload

```bash
curl -X POST http://localhost:3050/api/upload/multiple \
  -F "files=@./image1.jpg" \
  -F "files=@./image2.png"
```

### Test File Listing

```bash
curl http://localhost:3050/api/upload/list
```

### Test File Deletion

```bash
curl -X DELETE http://localhost:3050/api/upload/filename.pdf
```

---

## Troubleshooting

### Issue: Connection Refused

**Solution:**
- Check MinIO server is running
- Verify MINIO_ENDPOINT and MINIO_PORT
- Check firewall settings

### Issue: Access Denied

**Solution:**
- Verify MINIO_ACCESS_KEY and MINIO_SECRET_KEY
- Check MinIO user permissions
- Verify bucket exists and has correct policy

### Issue: File Type Not Allowed

**Solution:**
- Check file MIME type
- Update `fileFilter` in `uploadMiddleware.ts`
- Add MIME type to allowedMimeTypes array

### Issue: File Too Large

**Solution:**
- Check file size < 100MB
- Update `limits.fileSize` in `uploadMiddleware.ts`
- Increase Express body parser limit

---

## Production Checklist

- [ ] Set strong MINIO_ACCESS_KEY and MINIO_SECRET_KEY
- [ ] Enable SSL (MINIO_USE_SSL=true)
- [ ] Configure CDN for file delivery
- [ ] Set up backup strategy
- [ ] Monitor storage usage
- [ ] Implement file cleanup/archiving
- [ ] Add authentication middleware
- [ ] Configure CORS properly
- [ ] Set up logging and monitoring
- [ ] Test disaster recovery

---

## Performance Optimization

### Tips
1. Use CDN for file delivery
2. Enable gzip compression
3. Implement file caching
4. Use connection pooling
5. Optimize image sizes before upload
6. Implement lazy loading for file lists
7. Use streaming for large files

---

## Security Best Practices

1. **Never expose credentials** - Use environment variables
2. **Validate all inputs** - Check file types and sizes
3. **Sanitize filenames** - Remove special characters
4. **Use HTTPS** - Enable SSL for production
5. **Implement rate limiting** - Prevent abuse
6. **Add authentication** - Protect upload endpoints
7. **Scan for viruses** - Integrate antivirus scanning
8. **Monitor uploads** - Track suspicious activity

---

## Summary

✅ **Complete MinIO Upload System**
- Single & multiple file uploads
- Microservices architecture
- Comprehensive validation
- Error handling
- REST API documentation
- Production-ready

🚀 **Ready to use!**
