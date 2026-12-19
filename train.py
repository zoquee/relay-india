"""Train on daily pantry requests. Last 28 days are held out chronologically."""
import json
from pathlib import Path
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.metrics import mean_absolute_error

root = Path(__file__).parent / "public"
rng = np.random.default_rng(42)

def generate():
    for _ in range(80):
        series = []
        phase = rng.uniform(0, 6)
        level = rng.uniform(.5, 1.5)
        for day in range(150):
            weekly = [1.22, 1, .95, 1.08, 1.32, .75, .68][day % 7]
            level *= rng.uniform(.98, 1.02)
            series.append(level * weekly * (1 + .1*np.sin(phase+day/11)) * rng.normal(1, .055))
        yield series

def features(series):
    recent = np.asarray(series[-14:])
    return recent / recent.mean()

train, test = [], []
for series in generate():
    for day in range(14,len(series)):
        scale = np.mean(series[day-14:day])
        (train if day < 122 else test).append((features(series[:day]),series[day]/scale))
X,y = map(np.array,zip(*train))
V,t = map(np.array,zip(*test))
net = MLPRegressor(hidden_layer_sizes=(32,16,8), random_state=7, max_iter=350,
                   early_stopping=True).fit(X,y)
forest = RandomForestRegressor(n_estimators=32, max_depth=6, random_state=7).fit(X,y)
pred = net.predict(V)
tree_pred = forest.predict(V)
choices = [V[:,-7], tree_pred, pred, (pred+tree_pred)/2]
errors = [round(100*mean_absolute_error(t,x),3) for x in choices]
def encode(model):
    tree = model.tree_
    return [[int(f),float(v),int(l),int(r),float(a.item())] for f,v,l,r,a in
            zip(tree.feature, tree.threshold, tree.children_left, tree.children_right, tree.value)]
out = dict(layers=[(w.tolist(), b.tolist()) for w,b in zip(net.coefs_, net.intercepts_)],
           trees=[encode(tr) for tr in forest.estimators_], errors=errors,
           rows=len(X), holdout=len(V), fixture=[V[0].tolist(),[float(x[0]) for x in choices]])
(root/'models.js').write_text('const models='+json.dumps(out,separators=(',',':')))
print('Normalized MAE x 100:',errors)

