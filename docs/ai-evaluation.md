# AI classification evaluation

- Date: 2026-11-12T15:58:42.554Z
- Models that answered: gemini-3.5-flash-lite, gemini-3.5-flash, gemini-3.1-flash-lite-preview, gemini-flash-lite-latest
- Photos: 22 (0 errors), labelled by folder name in samples/photos
- Accuracy: 19/22 = 86.4%
- Accuracy when confidence >= 0.80: 19/21

Small sample: treat as indicative only. Photos are not the deployment distribution.

## Confusion matrix (rows = true, columns = predicted)

| true \ predicted | HDPE | LDPE | OTHER | PET | PP | PS | PVC |
|---|---|---|---|---|---|---|---|
| HDPE | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| LDPE | 0 | 2 | 0 | 1 | 0 | 0 | 0 |
| OTHER | 0 | 0 | 3 | 0 | 0 | 0 | 0 |
| PET | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| PP | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| PS | 0 | 0 | 1 | 0 | 0 | 2 | 0 |
| PVC | 0 | 0 | 0 | 0 | 0 | 0 | 4 |

## Per photo

| Photo | True | Predicted | Confidence | ms |
|---|---|---|---|---|
| HDPE/sample-2.1.jpg | HDPE | HDPE | 0.95 | 46068 |
| HDPE/sample-2.2.jpg | HDPE | HDPE | 0.85 | 2093 |
| HDPE/sample-2.3.jpg | HDPE | LDPE | 0.82 | 36945 |
| LDPE/sample-3.1.jpg | LDPE | LDPE | 0.9 | 5710 |
| LDPE/sample-3.2.jpg | LDPE | LDPE | 0.85 | 9480 |
| LDPE/sample-3.3.jpg | LDPE | PET | 0.85 | 15004 |
| OTHER/mlp-1.jpg | OTHER | OTHER | 0.95 | 16821 |
| OTHER/mlp-2.jpg | OTHER | OTHER | 0.9 | 4505 |
| OTHER/mlp-2.png | OTHER | OTHER | 0.95 | 7570 |
| PET/sample-1.1.jpg | PET | PET | 0.95 | 38931 |
| PET/sample-1.2.jpg | PET | PET | 0.9 | 34277 |
| PET/sample-1.3.jpg | PET | PET | 0.85 | 8153 |
| PP/pp-1.jpg | PP | PP | 0.85 | 11363 |
| PP/pp-2.jpg | PP | PP | 0.85 | 9542 |
| PP/pp-3.jpg | PP | PP | 0.9 | 11059 |
| PS/ps-1.jpg | PS | PS | 0.95 | 10791 |
| PS/ps-2.png | PS | PS | 0.85 | 15148 |
| PS/ps-3.jpg | PS | OTHER | 0.5 | 36562 |
| PVC/pvc-1.jpg | PVC | PVC | 0.85 | 24572 |
| PVC/pvc-2.jpg | PVC | PVC | 0.85 | 4507 |
| PVC/pvc-3.jpg | PVC | PVC | 0.95 | 20519 |
| PVC/pvc-4.jpg | PVC | PVC | 0.99 | 57060 |
