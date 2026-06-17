import urllib.request
import json

url = "http://127.0.0.1:8000/api/evaluate-sheet"
payload = {
    "data": [
        {"A": "10", "B": "20", "C": "=SUM(A1:B1)"},
        {"A": "30", "B": "40", "C": "=AVERAGE(A2:B2)"}
    ],
    "columns": ["A", "B", "C"]
}

req = urllib.request.Request(
    url, 
    data=json.dumps(payload).encode('utf-8'),
    headers={'Content-Type': 'application/json'}
)

try:
    with urllib.request.urlopen(req) as response:
        print("Status Code:", response.getcode())
        print("Body:", response.read().decode('utf-8'))
except urllib.error.HTTPError as e:
    print("HTTP Error Code:", e.code)
    print("HTTP Error Body:", e.read().decode('utf-8'))
except Exception as e:
    print("Error:", e)
