from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    
    mongodb_uri: str = "mongodb://localhost:27017/?replicaSet=rs0&directConnection=true"
    mongodb_db: str = "oms"
    storage_connection_string: str = "UseDevelopmentStorage=true"
    queue_name: str = "order-events"
    cors_origins: list[str] = ["http://localhost:5173"]

settings = Settings()