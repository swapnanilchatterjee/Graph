import GraphNeuralNetwork from '../modules/graphNeuralNetwork.js';
import * as tf from '@tensorflow/tfjs';

const container = document.getElementById('mynetwork');
const alertsDiv = document.getElementById('alerts');

// Initialize Graph Neural Network
let graph = new GraphNeuralNetwork([], [], {
    anomalyThreshold: 1.2,
    pageRankIterations: 20,
    convergenceThreshold: 1e-6
});

// Initialize visualization data sets
let data = {
    nodes: new vis.DataSet([]),
    edges: new vis.DataSet([])
};

// Initialize vis.js network
const network = new vis.Network(container, data, {
    nodes: { shape: 'dot', size: 20, font: { size: 14 } },
    edges: { arrows: 'to' },
    physics: { enabled: true }
});

// Learn anomalies using TensorFlow.js
async function learnAnomalies() {
    const nodeIds = Object.keys(graph.nodeFeatures);
    if (nodeIds.length === 0) return;

    const featureArray = nodeIds.map(id => {
        const f = graph.nodeFeatures[id];
        return [f.pageRank, f.betweennessCentrality, f.clusteringCoefficient, f.dreadScore];
    });

    const tensor = tf.tensor2d(featureArray);
    const normalized = tf.div(tensor, tf.max(tensor, 0));

    const model = tf.sequential();
    model.add(tf.layers.dense({ units: 4, inputShape: [4], activation: 'relu' }));
    model.add(tf.layers.dense({ units: 1, activation: 'sigmoid' }));
    model.compile({ optimizer: 'adam', loss: 'binaryCrossentropy' });

    const labels = nodeIds.map(id => graph.nodeFeatures[id].anomalyScore > 1 ? 1 : 0);
    const labelTensor = tf.tensor2d(labels, [labels.length, 1]);

    await model.fit(normalized, labelTensor, { epochs: 50, verbose: 0 });

    const predictions = model.predict(normalized);
    const predData = await predictions.data();

    nodeIds.forEach((id, index) => {
        graph.nodeFeatures[id].anomalyScore = predData[index];
    });

    updateGraph();
    renderAlerts();
}

// Update the graph visualization
function updateGraph() {
    data.nodes.clear();
    data.edges.clear();

    data.nodes.add(graph.nodes.map(node => ({
        id: node.id,
        label: node.id,
        color: graph.nodeFeatures[node.id]?.anomalyScore > graph.config.anomalyThreshold ? 'red' : 'green'
    })));

    data.edges.add(graph.edges.map(edge => ({
        from: edge.source,
        to: edge.target,
        label: edge.type || '',
        value: edge.weight || 1
    })));
}

// Render alerts based on anomaly scores
function renderAlerts() {
    const anomalies = Object.values(graph.nodeFeatures)
        .filter(f => f.anomalyScore > graph.config.anomalyThreshold)
        .sort((a, b) => b.anomalyScore - a.anomalyScore);

    if (anomalies.length === 0) {
        alertsDiv.innerHTML = "<p>No anomalies detected</p>";
    } else {
        alertsDiv.innerHTML = anomalies.map(f => `
            <div class="alert">
                <strong>${f.id}</strong> - Score: ${f.anomalyScore.toFixed(2)}<br/>
                Type: ${f.type}<br/>
                PageRank: ${f.pageRank.toFixed(2)}, DREAD: ${f.dreadScore.toFixed(2)}
            </div>
        `).join('');
    }
}

// Load initial graph data
function loadInitialGraph(graphData) {
    graph.nodes = graphData.nodes || [];
    graph.edges = graphData.edges || [];
    
    graph.adjacencyMatrix = graph.buildAdjacencyMatrix();
    graph.nodeFeatures = graph.initializeNodeFeatures();
    graph.analyze();

    updateGraph();
    learnAnomalies();
}

// Process individual log entries (edge events)
function processLogs(log) {
    if (log.source && log.target) {
        if (!graph.nodes.find(n => n.id === log.source)) {
            graph.nodes.push({ id: log.source });
        }
        if (!graph.nodes.find(n => n.id === log.target)) {
            graph.nodes.push({ id: log.target });
        }
        graph.edges.push({
            source: log.source,
            target: log.target,
            type: log.type || '',
            weight: log.weight || 1
        });

        graph.adjacencyMatrix = graph.buildAdjacencyMatrix();
        graph.nodeFeatures = graph.initializeNodeFeatures();
        graph.analyze();

        updateGraph();
        learnAnomalies();
    }
}

// Connect to the WebSocket server
function connectWebSocket() {
    const socket = new WebSocket('ws://localhost:8080');

    socket.addEventListener('open', () => {
        console.log('WebSocket connected');
    });

    socket.addEventListener('message', event => {
        const message = JSON.parse(event.data);

        if (message.type === 'graph_data') {
            console.log('Received initial graph data:', message.data);
            loadInitialGraph(message.data);
        } else if (message.type === 'edge_event') {
            console.log('Received edge event:', message);
            processLogs(message);
        } else {
            console.log('Received unknown format message:', message);
            processLogs(message);
        }
    });

    socket.addEventListener('error', error => {
        console.error('WebSocket error:', error);
    });

    socket.addEventListener('close', () => {
        console.log('WebSocket connection closed');
    });
}

// Start the application when the window loads
window.onload = () => {
    connectWebSocket();
};
