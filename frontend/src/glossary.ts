// Plain-English explanations shown as tooltips. Written for someone who has never studied finance.
export const G = {
  status: "Status uses a fixed, documented rule: ALERT if the monitored model issued an alert at this close; UNUSUAL if, without an alert, any monitored indicator is above its 80th percentile of the previous 5 years; otherwise NORMAL. It is not a forecast.",
  model: "Monitored model: a Bayesian logistic regression that uses the graph-instability measures plus standard market controls (VIX, VIX change, realised volatility, average correlation). It outputs a probability that a stress period starts within 10 trading days; an alert fires when it crosses a threshold chosen on earlier validation data.",
  edges: "Arrows show estimated directed statistical dependence from VarLiNGAM on the previous 500 trading days: 'A → B' means movements in A help explain same-day movements in B in the model. This is not proof that A causes B.",
  replay: "Historical replay: you are viewing what the saved research outputs showed as of the selected past date. Nothing here is live market data.",
  rocauc: "ROC-AUC: how well a signal ranks the days before stress above other calm days. 0.5 = no better than chance, 1.0 = perfect.",
  prauc: "PR-AUC: precision-recall area; rewards signals that are right when they flag rare events. Compare with the base rate (share of positive days).",
  ci: "95% confidence interval from a paired block bootstrap of the test days: the range of values consistent with the data.",
};
