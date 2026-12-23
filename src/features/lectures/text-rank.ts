// L2-normalization makes a dot product equal to cosine similarity.
type Vector = Map<string, number>;

export function tfIdf(documents: string[][]): Vector[] {
  const frequency: Vector = new Map();
  const vectors = documents.map((words) => {
    const counts: Vector = new Map();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    for (const word of counts.keys()) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    return counts;
  });
  for (const vector of vectors) {
    let sum = 0;
    for (const [word, count] of vector) {
      const idf = 1 + Math.log((1 + documents.length) / (1 + frequency.get(word)!));
      const weight = (1 + Math.log(count)) * idf;
      vector.set(word, weight);
      sum += weight * weight;
    }
    const norm = Math.sqrt(sum);
    for (const [word, weight] of vector) vector.set(word, weight / norm);
  }
  return vectors;
}

export function cosine(a: Vector, b: Vector): number {
  let score = 0;
  for (const [term, weight] of a) score += weight * (b.get(term) ?? 0);
  return score;
}

// An inverted index avoids comparing unrelated sentences. Only a small
// weighted neighborhood per sentence is stored for the rank iterations.
function graph(vectors: Vector[]) {
  const postings = new Map<string, number[]>();
  vectors.forEach((vector, i) => {
    for (const term of vector.keys()) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term)!.push(i);
    }
  });
  return vectors.map((vector, i) => {
    const scores = new Map<number, number>();
    for (const [term, weight] of vector) {
      for (const j of postings.get(term)!) {
        if (i !== j) scores.set(j, (scores.get(j) ?? 0) + weight * vectors[j].get(term)!);
      }
    }
    const neighbors = [...scores].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const sum = neighbors.reduce((total, [, weight]) => total + weight, 0);
    return neighbors.map(([target, weight]) => ({ target, share: weight / sum }));
  });
}

export function textRank(vectors: Vector[]): number[] {
  if (!vectors.length) return [];
  const edges = graph(vectors);
  const damping = 0.85;
  let rank = vectors.map(() => 1);
  for (let step = 0; step < 30; step++) {
    const sink = edges.reduce((sum, row, i) => (row.length ? sum : sum + rank[i]), 0);
    const baseline = 1 - damping + (damping * sink) / vectors.length;
    const next = rank.map(() => baseline);
    edges.forEach((row, i) => {
      for (const { target, share } of row) next[target] += damping * rank[i] * share;
    });
    const done = next.every((value, i) => Math.abs(value - rank[i]) < 1e-5);
    rank = next;
    if (done) break;
  }
  const peak = Math.max(...rank);
  return rank.map((value) => value / peak);
}
