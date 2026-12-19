function predict(series) {
  const scale = series.reduce((a, b) => a + b, 0) / 14;
  if (!scale) return [0, 0, 0, 0];
  let x = series.map((v) => v / scale);
  let forest = 0;
  for (let tree of models.trees) {
    let i = 0;
    while (tree[i][0] >= 0) {
      const [feature, cut, left, right] = tree[i];
      i = Math.fround(x[feature]) <= cut ? left : right;
    }
    forest += tree[i][4] / models.trees.length;
  }
  for (const [weights, bias] of models.layers) {
    x = bias.map((b, j) =>
      Math.max(
        0,
        x.reduce((sum, v, i) => sum + v * weights[i][j], b),
      ),
    );
  }
  return [
    series[7],
    scale * forest,
    scale * x[0],
    (scale * (forest + x[0])) / 2,
  ];
}
