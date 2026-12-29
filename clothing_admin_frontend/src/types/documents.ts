export interface Document {
  id: string;
  document_type: string;
  title: string;
  description: string;
  status: string;
  reference_number: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export interface StorageUsage {
  bytes_used: number;
  quota_bytes: number;
  percent_used: number;
}
