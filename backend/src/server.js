require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const chatRoutes = require('./routes/chat');
const webhookRoutes = require('./routes/webhooks');
const adminRoutes = require('./routes/admin');
const callRoutes = require('./routes/calls');

// Import services for health checks
const GrokService = require('./services/grok');
const ZadarmaService = require('./services/zadarma');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../frontend')));

// Routes
app.use('/api/chat', chatRoutes);
app.use('/api/webhook', webhookRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/calls', callRoutes);

// Health check with all services
app.get('/api/health', async (req, res) => {
  try {
    const grokService = new GrokService();
    const zadarmaService = new ZadarmaService();
    
    const [grokHealth, zadarmaHealth] = await Promise.all([
      grokService.healthCheck().catch(e => ({ status: 'error', error: e.message })),
      zadarmaService.healthCheck().catch(e => ({ status: 'error', error: e.message }))
    ]);
    
    res.json({ 
      status: 'ok',
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV,
      services: {
        grok: grokHealth,
        zadarma: zadarmaHealth,
        supabase: 'connected'
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Serve frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/index.html'));
});

// Serve admin dashboard
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/admin.html'));
});

// Serve lead capture form
app.get('/form', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/form.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`💬 Chat widget: http://localhost:${PORT}`);
  console.log(`📝 Lead form: http://localhost:${PORT}/form`);
  console.log(`📊 Admin dashboard: http://localhost:${PORT}/admin`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
});

module.exports = app;