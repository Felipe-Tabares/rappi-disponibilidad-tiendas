# Infraestructura de la prueba técnica: red propia (aislada del resto de la cuenta),
# una máquina con IP fija y el registro A de datos.qoralabs.co. Caddy saca el HTTPS solo.

data "aws_ec2_instance_type_offerings" "zonas" {
  filter {
    name   = "instance-type"
    values = [var.tipo_instancia]
  }
  location_type = "availability-zone"
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-resolute-26.04-arm64-server-*"]
  }
  filter {
    name   = "architecture"
    values = ["arm64"]
  }
}

data "aws_route53_zone" "qoralabs" {
  name         = var.zona
  private_zone = false
}

# --- Red propia ---
resource "aws_vpc" "red" {
  cidr_block           = "10.42.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "rappi-prueba-red" }
}

resource "aws_internet_gateway" "salida" {
  vpc_id = aws_vpc.red.id
  tags   = { Name = "rappi-prueba-salida" }
}

resource "aws_subnet" "publica" {
  vpc_id                  = aws_vpc.red.id
  cidr_block              = "10.42.1.0/24"
  availability_zone       = sort(data.aws_ec2_instance_type_offerings.zonas.locations)[0]
  map_public_ip_on_launch = true # para que el arranque descargue paquetes antes de la IP fija
  tags                    = { Name = "rappi-prueba-publica" }
}

resource "aws_route_table" "publica" {
  vpc_id = aws_vpc.red.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.salida.id
  }
  tags = { Name = "rappi-prueba-rutas" }
}

resource "aws_route_table_association" "publica" {
  subnet_id      = aws_subnet.publica.id
  route_table_id = aws_route_table.publica.id
}

resource "aws_security_group" "web" {
  name        = "rappi-prueba-web"
  description = "HTTP y HTTPS publicos; SSH solo desde la IP de Felipe"
  vpc_id      = aws_vpc.red.id

  ingress {
    description = "HTTP (Caddy redirige a HTTPS y valida el certificado)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "SSH solo Felipe"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["${var.ip_admin}/32"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = { Name = "rappi-prueba-web" }
}

# --- Llave SSH (se genera aquí y queda solo en este Mac, chmod 600) ---
resource "tls_private_key" "ssh" {
  algorithm = "ED25519"
}

resource "aws_key_pair" "prueba" {
  key_name   = "rappi-prueba"
  public_key = tls_private_key.ssh.public_key_openssh
  tags       = { Name = "rappi-prueba" }
}

resource "local_sensitive_file" "llave_ssh" {
  content         = tls_private_key.ssh.private_key_openssh
  filename        = "${path.module}/rappi-prueba.pem"
  file_permission = "0600"
}

# --- Rol de la máquina (lo crea Felipe en la consola; aquí solo se le arma el perfil) ---
data "aws_iam_role" "servidor" {
  name = var.rol_servidor
}

resource "aws_iam_instance_profile" "servidor" {
  name = "rappi-prueba-servidor-perfil"
  role = data.aws_iam_role.servidor.name
}

# --- Máquina ---
resource "aws_instance" "servidor" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.tipo_instancia
  subnet_id              = aws_subnet.publica.id
  vpc_security_group_ids = [aws_security_group.web.id]
  key_name               = aws_key_pair.prueba.key_name
  iam_instance_profile   = aws_iam_instance_profile.servidor.name
  user_data              = file("${path.module}/preparar.sh")

  metadata_options {
    http_tokens = "required" # IMDSv2
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
    encrypted   = true
    tags        = { Name = "rappi-prueba-disco", Proyecto = "rappi-prueba" }
  }

  tags = { Name = "rappi-prueba-servidor" }
}

# --- IP fija y subdominio ---
resource "aws_eip" "fija" {
  domain   = "vpc"
  instance = aws_instance.servidor.id
  tags     = { Name = "rappi-prueba-ip" }
}

resource "aws_route53_record" "datos" {
  zone_id = data.aws_route53_zone.qoralabs.zone_id
  name    = var.subdominio
  type    = "A"
  ttl     = 60
  records = [aws_eip.fija.public_ip]
}
