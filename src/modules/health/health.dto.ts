export interface HealthResponseDto {
  status: "ok" | "unavailable";
  timestamp: string;
}

export interface ReadinessResponseDto extends HealthResponseDto {
  database: "connected" | "disconnected";
}
