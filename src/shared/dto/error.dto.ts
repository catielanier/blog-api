export interface ErrorDetailDto {
  field: string;
  message: string;
}

export interface ErrorResponseDto {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: ErrorDetailDto[];
  };
}
