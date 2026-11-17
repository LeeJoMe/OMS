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

** To check logs **

```

az webapp log tail --name app-oms-api-leena --resource-group rg-oms-dev

```

** Genereta publish profile  **

```
az webapp deployment list-publishing-profiles --name app-oms-api-leena --resource-group rg-oms-dev --xml

az functionapp deployment list-publishing-profiles --name func-oms-processor-leena --resource-group rg-oms-dev --xml

```

** How to get the list of IP addresses to whitelist for Atlas access from Azure**

```
az webapp show --name app-oms-api-leena --resource-group rg-oms-dev --query "possibleOutboundIpAddresses" -o tsv

az functionapp show --name func-oms-processor-leena --resource-group rg-oms-dev --query "possibleOutboundIpAddresses" -o tsv

```