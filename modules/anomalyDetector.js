export function detectAnomalies({ nodes, edges, features, k }) {
    const anomalies = [];
    for (const id in features) {
        const f = features[id];
        if (f.pageRank > k || f.dreadScore > k) {
            anomalies.push({ nodeId: id, score: Math.max(f.pageRank, f.dreadScore) });
        }
    }
    return anomalies;
}
