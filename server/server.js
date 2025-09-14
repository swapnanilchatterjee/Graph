import { WebSocketServer } from 'ws';   // Correct import for WebSocketServer
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 8080;

// Create WebSocket server
const wss = new WebSocketServer({ port: PORT }, () => {
    console.log(`WebSocket server is running on ws://localhost:${PORT}`);
});

// Load graph data from file
const dataPath = path.join(__dirname, '../data/sampleLogs.json');
let graphData = {};

try {
    const rawData = fs.readFileSync(dataPath);
    graphData = JSON.parse(rawData);
    console.log(`Loaded graph data with ${graphData.nodes?.length || 0} nodes and ${graphData.edges?.length || 0} edges from ${dataPath}`);
} catch (error) {
    console.error("Error loading graph data:", error);
    process.exit(1);
}

// Handle client connections
wss.on('connection', ws => {
    console.log('Client connected');

    // Send the complete graph data immediately
    ws.send(JSON.stringify({
        type: 'graph_data',
        data: graphData,
        timestamp: new Date().toISOString()
    }));
    console.log("Sent graph data to client");

    // Send individual edges as events over time
    let edgeIndex = 0;
    const edges = graphData.edges || [];

    const interval = setInterval(() => {
        if (edgeIndex < edges.length) {
            const edge = { 
                ...edges[edgeIndex], 
                timestamp: new Date().toISOString(),
                type: 'edge_event'
            };
            ws.send(JSON.stringify(edge));
            console.log("Sent edge event:", edge);
            edgeIndex++;
        } else {
            clearInterval(interval);
            console.log("All edge events sent to client");
        }
    }, 2000); // send an edge event every 2 seconds

    ws.on('close', () => {
        console.log('Client disconnected');
        clearInterval(interval);
    });

    ws.on('error', error => {
        console.error('WebSocket error:', error);
    });
});
