# Frontend Setup Guide

## Prerequisites
- Node.js (v16 or higher)
- Backend server running (see BACKEND_SETUP.md)

## Step 1: Install Dependencies

```bash
cd frontend
npm install
```

**Expected Output:**
```
added 1500+ packages in 30s
```

## Step 2: Configure Environment Variables

Create a `.env` file in the `frontend` directory:

```bash
# Create .env file
touch .env
```

Add the following to `.env`:

```env
# Backend API URL
REACT_APP_API_URL=http://localhost:5000/api

# Optional: If backend is on different port
# REACT_APP_API_URL=http://localhost:5001/api

# Use the computer's LAN IP for phone-based QR verification.
# Replace 192.168.1.100 with the address shown by the frontend start command.
REACT_APP_API_URL=http://192.168.1.100:5001/api
REACT_APP_PUBLIC_URL=http://192.168.1.100:3000
```

`REACT_APP_PUBLIC_URL` is the URL encoded into certificate QR codes. A phone cannot
open `localhost` because that points to the phone itself. Both devices must be on the
same Wi-Fi network, and the backend port must be allowed through the computer firewall.

## Step 3: Start the Frontend Development Server

```bash
npm start
```

**Expected Output:**
```
Compiled successfully!

You can now view student-records-blockchain-frontend in the browser.

  Local:            http://localhost:3000
  On Your Network:  http://192.168.1.x:3000

Note that the development build is not optimized.
To create a production build, use npm run build.

webpack compiled successfully
```

## Step 4: Access the Application

Open your browser and navigate to:
```
http://localhost:3000
```

**What You'll See:**
- Modern dark UI with glassmorphism effects
- Redirects to `/login` page
- Placeholder login page (UI to be implemented)

## Current Frontend Status

### Implemented:
- React 18 project structure
- Modern design system (dark mode, glassmorphism)
- Authentication context for state management
- Protected routes for role-based access
- API utility with JWT token interceptor
- Routing setup for all user roles

### To Be Implemented (Placeholders):
- Login page UI
- Signup page UI
- Super Admin Dashboard
- Org Admin Dashboard
- Student Dashboard
- File upload component
- Approval progress visualization
- Migration request interface

## Testing the Frontend

### 1. Check Routing

Navigate to different routes:
- `http://localhost:3000/login` - Login page
- `http://localhost:3000/signup` - Signup page
- `http://localhost:3000/super-admin` - Redirects to login (protected)
- `http://localhost:3000/org-admin` - Redirects to login (protected)
- `http://localhost:3000/student` - Redirects to login (protected)

### 2. Check API Connection

Open browser console (F12) and check for errors. The app should connect to the backend API.

### 3. Verify Design System

You should see:
- Dark blue background (#0a0e27)
- Glassmorphism effects on cards
- Inter font from Google Fonts
- Smooth animations

## Project Structure

```
frontend/
├── public/
│   └── index.html              # HTML template with Google Fonts
├── src/
│   ├── context/
│   │   └── AuthContext.jsx     # Authentication state management
│   ├── utils/
│   │   └── api.js              # Axios instance with JWT interceptor
│   ├── App.jsx                 # Main app with routing
│   ├── index.js                # React entry point
│   └── index.css               # Modern design system
├── package.json
└── .env
```

## Available Scripts

### `npm start`
Runs the app in development mode on http://localhost:3000

### `npm run build`
Builds the app for production to the `build` folder

### `npm test`
Launches the test runner

## Design System Reference

### Colors
```css
--color-primary: #6366f1      /* Indigo */
--color-secondary: #ec4899    /* Pink */
--color-success: #10b981      /* Green */
--color-danger: #ef4444       /* Red */
--color-bg-primary: #0a0e27   /* Dark blue */
```

### Components Available
- `.card` - Glassmorphism card
- `.btn-primary` - Primary button with gradient
- `.btn-secondary` - Secondary button
- `.input-field` - Styled input field
- `.badge-success` - Success badge
- `.badge-warning` - Warning badge
- `.badge-danger` - Danger badge
- `.progress-bar` - Progress bar with fill

### Utility Classes
- `.flex-center` - Center content
- `.flex-between` - Space between
- `.grid-2` - 2-column grid
- `.grid-3` - 3-column grid
- `.fade-in` - Fade in animation

## Next Steps: Implementing UI Pages

### 1. Create Login Page

Create `src/pages/Login.jsx`:
```jsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await api.post('/auth/login', { email, password });
      login(response.data.data.token, response.data.data.user);
      
      // Redirect based on role
      const role = response.data.data.user.role;
      if (role === 'super_admin') navigate('/super-admin');
      else if (role === 'org_admin') navigate('/org-admin');
      else navigate('/student');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-center" style={{ minHeight: '100vh' }}>
      <div className="card" style={{ maxWidth: '400px', width: '100%' }}>
        <h2>Login</h2>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label">Email</label>
            <input
              type="email"
              className="input-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="input-group">
            <label className="input-label">Password</label>
            <input
              type="password"
              className="input-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
```

Then import it in `App.jsx`:
```jsx
import Login from './pages/Login';
```

### 2. Similar Pattern for Other Pages
- Create `src/pages/Signup.jsx`
- Create `src/pages/SuperAdminDashboard.jsx`
- Create `src/pages/OrgAdminDashboard.jsx`
- Create `src/pages/StudentDashboard.jsx`

## Troubleshooting

### CORS Error
```
Access to XMLHttpRequest blocked by CORS policy
```
**Solution:** Backend already has CORS enabled. Make sure backend is running.

### API Connection Error
```
Network Error
```
**Solution:** 
- Check if backend is running on port 5000
- Verify `REACT_APP_API_URL` in `.env`
- Restart frontend after changing `.env`

### Port Already in Use
```
Something is already running on port 3000
```
**Solution:** 
- Press `Y` to run on different port
- Or kill process on port 3000:
  ```bash
  lsof -i :3000
  kill -9 <PID>
  ```

### Module Not Found
```
Module not found: Can't resolve 'react-router-dom'
```
**Solution:** 
```bash
npm install
```

## Testing with Backend

### 1. Test Login Flow

1. Make sure backend is running
2. Navigate to http://localhost:3000/login
3. Enter super admin credentials:
   - Email: `admin@example.com`
   - Password: `Admin@123`
4. Should redirect to super admin dashboard

### 2. Test Protected Routes

1. Without logging in, try to access:
   - http://localhost:3000/super-admin
2. Should redirect to `/login`

### 3. Test API Calls

Open browser console and check Network tab:
- Login request should go to `http://localhost:5000/api/auth/login`
- Should receive JWT token in response
- Token should be stored in localStorage

## Production Build

To create optimized production build:

```bash
npm run build
```

This creates a `build` folder with optimized files ready for deployment.

## Next Steps

1. Frontend is running
2. Implement Login page UI
3. Implement Signup page UI
4. Build dashboards for each role
5. Add file upload component
6. Implement approval progress visualization
7. Deploy to hosting (Vercel, Netlify, etc.)
