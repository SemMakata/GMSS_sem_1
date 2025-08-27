const express = require('express');
const https = require('https');
const fs = require('fs');
const path = require('path');
const net = require('net');

const app = express();

// Serve static files from current directory
app.use(express.static('.'));

// Default route serves index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Function to check if port is available
const isPortAvailable = (port) => {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.listen(port, '0.0.0.0', () => {
            server.close();
            resolve(true);
        });
        server.on('error', () => {
            resolve(false);
        });
    });
};

// Function to find next available port
const findAvailablePort = async (startPort = 5500, maxTries = 10) => {
    for (let i = 0; i < maxTries; i++) {
        const port = startPort + i;
        if (await isPortAvailable(port)) {
            return port;
        }
    }
    throw new Error(`No available port found between ${startPort} and ${startPort + maxTries - 1}`);
};

// Create self-signed certificate for local development
const createSelfSignedCert = () => {
    const { execSync } = require('child_process');
    
    try {
        // Check if cert files exist
        if (!fs.existsSync('server.key') || !fs.existsSync('server.crt')) {
            console.log('Creating self-signed certificate...');
            
            // Create private key
            execSync('openssl genrsa -out server.key 2048');
            
            // Create certificate
            execSync(`openssl req -new -x509 -key server.key -out server.crt -days 365 -subj "/C=US/ST=State/L=City/O=Organization/CN=192.168.2.215"`);
            
            console.log('Self-signed certificate created successfully!');
        }
        
        return {
            key: fs.readFileSync('server.key'),
            cert: fs.readFileSync('server.crt')
        };
    } catch (error) {
        console.error('Error creating certificate:', error.message);
        console.log('\nPlease run these commands manually:');
        console.log('openssl genrsa -out server.key 2048');
        console.log('openssl req -new -x509 -key server.key -out server.crt -days 365 -subj "/C=US/ST=State/L=City/O=Organization/CN=192.168.2.215"');
        process.exit(1);
    }
};

// Try to create HTTPS server with self-signed certificate
const startServer = async () => {
    try {
        const credentials = createSelfSignedCert();
        const httpsPort = await findAvailablePort(5500);
        
        const httpsServer = https.createServer(credentials, app);
        
        httpsServer.listen(httpsPort, '0.0.0.0', () => {
            console.log(`🚀 HTTPS Server running on port ${httpsPort}`);
            console.log(`📱 Local: https://localhost:${httpsPort}`);
            
            // Get local IP address
            const os = require('os');
            const networkInterfaces = os.networkInterfaces();
            let localIP = 'localhost';
            
            for (const interfaceName in networkInterfaces) {
                const networkInterface = networkInterfaces[interfaceName];
                for (const network of networkInterface) {
                    if (network.family === 'IPv4' && !network.internal) {
                        localIP = network.address;
                        break;
                    }
                }
                if (localIP !== 'localhost') break;
            }
            
            console.log(`📱 Network: https://${localIP}:${httpsPort}`);
            console.log(`\n🔧 VS Code Integration: Port ${httpsPort} auto-selected`);
            console.log('⚠️  You\'ll need to accept the self-signed certificate in your browser');
            console.log('   On iPhone: Go to Settings > General > About > Certificate Trust Settings');
            console.log('   and enable full trust for the certificate after visiting the site');
        });
        
    } catch (error) {
        console.error('Failed to start HTTPS server:', error.message);
        console.log('\nFalling back to HTTP server...');
        
        try {
            const httpPort = await findAvailablePort(5502);
            
            // Fallback to HTTP server
            app.listen(httpPort, '0.0.0.0', () => {
                console.log(`🌐 HTTP Server running on port ${httpPort}`);
                console.log(`📱 Local: http://localhost:${httpPort}`);
                console.log(`📱 Network: http://192.168.2.215:${httpPort}`);
                console.log(`\n🔧 VS Code Integration: Port ${httpPort} auto-selected`);
                console.log('\n⚠️  Note: Device motion will not work over HTTP on iOS');
            });
        } catch (portError) {
            console.error('Failed to find available port for HTTP server:', portError.message);
        }
    }
};

startServer();
