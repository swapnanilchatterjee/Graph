export function calculateDREADScore(node, maxValues, edges) {
    const score = (
        (node.inDegree / maxValues.inDegree) +
        (node.outDegree / maxValues.outDegree) +
        (node.betweennessCentrality / maxValues.centrality) +
        (node.pageRank / maxValues.pageRank) +
        (node.totalDegree / maxValues.totalDegree)
    );
    return score * 10;
}
