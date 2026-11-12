# OMS
A web based inventory and order management system

Run these three things, each in its own PowerShell window, then open the browser.

**Window 1: Database**
```powershell
cd C:\Users\leena\SE511\OMS
docker compose up -d
```

**Window 2: API**
```powershell
cd C:\Users\leena\SE511\OMS\api
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8001
```

**Window 3: UI**
```powershell
cd C:\Users\leena\SE511\OMS\frontend
npm run dev
```

** Function App**
```
cd C:\Users\leena\SE511\OMS\function
func start

```

**Browser:** go to `http://localhost:5173`

Leave all three windows open while you use the UI.