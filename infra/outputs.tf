output "ip_publica" { value = aws_eip.fija.public_ip }
output "url" { value = "https://${var.subdominio}" }
output "subdominio" { value = var.subdominio }
output "ssh" { value = "ssh -i infra/rappi-prueba.pem ubuntu@${aws_eip.fija.public_ip}" }
