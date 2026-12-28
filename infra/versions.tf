terraform {
  required_version = ">= 1.6"
  required_providers {
    aws   = { source = "hashicorp/aws", version = "5.100.0" }
    tls   = { source = "hashicorp/tls", version = "4.4.1" }
    local = { source = "hashicorp/local", version = "2.9.1" }
  }
}

provider "aws" {
  region  = var.region
  profile = var.perfil
  # La política IAM solo deja crear lo que lleve esta etiqueta.
  default_tags {
    tags = { Proyecto = "rappi-prueba", Responsable = "Felipe Tabares" }
  }
}
