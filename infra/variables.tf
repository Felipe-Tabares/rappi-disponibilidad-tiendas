variable "region" {
  type    = string
  default = "us-east-1"
}

variable "perfil" {
  description = "Perfil del CLI con el usuario IAM temporal rappi-prueba-terraform"
  type        = string
  default     = "rappi-prueba"
}

variable "tipo_instancia" {
  description = "t4g.small: 2 vCPU ARM y 2 GB, alcanza para Docker, Caddy, una API y pandas"
  type        = string
  default     = "t4g.small"
}

variable "ip_admin" {
  description = "IP pública del administrador (SSH solo desde ahí, /32)"
  type        = string
}

variable "zona" {
  type    = string
  default = "qoralabs.co"
}

variable "subdominio" {
  description = "La política IAM solo permite este nombre"
  type        = string
  default     = "datos.qoralabs.co"
}

variable "rol_servidor" {
  description = "Rol creado en la consola (S3, Session Manager); Terraform solo lo usa"
  type        = string
  default     = "rappi-prueba-servidor"
}
