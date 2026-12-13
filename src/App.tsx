import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useRef } from 'react'
import Rail from './components/Rail/Rail'
import Home from './pages/Home/Home'
import Work from './pages/Work/Work'
import Connect from './pages/Connect/Contact'
import ProjectDetail from './pages/ProjectDetail'
import NotFound from './pages/NotFound/NotFound' // Import the NotFound component
import CustomCursor from './components/CustomCursor/CustomCursor'
import { ThemeProvider } from './context/ThemeContext'

import './App.css'
// Import bootstrap CSS for shop scaffolding
import 'bootstrap/dist/css/bootstrap.min.css';
// Shop-related imports temporarily disabled
// import Shop from './pages/Shop/Shop';
// import ProductDetail from './pages/ProductDetail/ProductDetail';
// import Cart from './pages/Cart/Cart';

function App() {
  const appRef = useRef<HTMLDivElement>(null);

  // Favicon animation is handled in `index.html` via a lightweight canvas-based script
  // (This avoids duplicate animations and ensures the social preview meta tags remain static.)


  return (
    <ThemeProvider>
        <Router>
        <CustomCursor />
        <div className="app-wrapper">
          <div className="navbar-wrapper">
            <Rail />
          </div>
          {/* Removed animation wrapper */}
          <div className="content-wrapper">
            <div className="app" ref={appRef}>
              <main>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/work" element={<Work />} />
                  {/* Use ProjectDetail for all project routes */}
                  <Route path="/work/project/:projectId" element={<ProjectDetail />} />
                  {/* Redirect /about to /connect */}
                  <Route path="/about" element={<Navigate to="/connect" replace />} />
                  <Route path="/connect" element={<Connect />} />
                  {/* Shop routes temporarily disabled */}
                  {/* <Route path="/shop" element={<Shop />} />
                  <Route path="/shop/product/:id" element={<ProductDetail />} />
                  <Route path="/shop/cart" element={<Cart />} /> */}
                  {/* Catch-all route for 404 Not Found page */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </main>
            </div>
          </div>
        </div>
        </Router>
    </ThemeProvider>
  )
}

export default App
