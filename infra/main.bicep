targetScope = 'resourceGroup'

@description('Lowercase letters and digits only, 3 to 12 characters. Makes resource names unique.')
@minLength(3)
@maxLength(12)
param nameSuffix string

@description('Region for every resource. Must be on the subscription allow list.')
param location string = 'westus'

@secure()
@description('MongoDB Atlas connection string.')
param mongodbUri string

@description('Atlas database name. Must match the database the role is granted on.')
param mongodbDb string = 'OMS'

@minValue(1)
@description('How long a processing claim is protected before another worker may take over (NFR-04).')
param processingLeaseMinutes int = 5

var storageName = 'stoms${nameSuffix}'
var apiPlanName = 'plan-oms-api-${nameSuffix}'
var apiAppName = 'app-oms-api-${nameSuffix}'
var funcPlanName = 'plan-oms-func-${nameSuffix}'
var funcAppName = 'func-oms-processor-${nameSuffix}'
var leaseMinutesText = '${processingLeaseMinutes}'

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
  }
}

resource queueService 'Microsoft.Storage/storageAccounts/queueServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource orderQueue 'Microsoft.Storage/storageAccounts/queueServices/queues@2023-05-01' = {
  parent: queueService
  name: 'order-events'
}

var storageConnection = 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'

resource apiPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: apiPlanName
  location: location
  kind: 'linux'
  sku: {
    name: 'B1'
    tier: 'Basic'
  }
  properties: {
    reserved: true
  }
}

resource apiApp 'Microsoft.Web/sites@2023-12-01' = {
  name: apiAppName
  location: location
  kind: 'app,linux'
  properties: {
    serverFarmId: apiPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'PYTHON|3.11'
      appCommandLine: 'gunicorn -k uvicorn.workers.UvicornWorker -w 2 -b 0.0.0.0:8000 app.main:app'
      alwaysOn: true
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      healthCheckPath: '/health'
      appSettings: [
        { name: 'MONGODB_URI', value: mongodbUri }
        { name: 'MONGODB_DB', value: mongodbDb }
        { name: 'STORAGE_CONNECTION_STRING', value: storageConnection }
        { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'true' }
      ]
    }
  }
}

resource funcPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: funcPlanName
  location: location
  kind: 'functionapp'
  sku: {
    name: 'Y1'
    tier: 'Dynamic'
  }
  properties: {
    reserved: true
  }
}

resource functionApp 'Microsoft.Web/sites@2023-12-01' = {
  name: funcAppName
  location: location
  kind: 'functionapp,linux'
  properties: {
    serverFarmId: funcPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'Python|3.11'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: [
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'python' }
        { name: 'AzureWebJobsStorage', value: storageConnection }
        { name: 'MONGODB_URI', value: mongodbUri }
        { name: 'MONGODB_DB', value: mongodbDb }
        { name: 'PROCESSING_LEASE_MINUTES', value: leaseMinutesText }
      ]
    }
  }
  dependsOn: [
    orderQueue
  ]
}

output apiName string = apiApp.name
output apiUrl string = 'https://${apiApp.properties.defaultHostName}'
output functionName string = functionApp.name