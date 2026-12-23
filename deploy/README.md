# Construcasa ERP en la mini PC: guía paso a paso

Todo corre en tu mini PC: base de datos, sistema y archivos (contratos, INE).
Desde fuera se entra solo por Cloudflare, sin abrir puertos en el módem.
Cada noche sale una copia cifrada a tu Google Drive.

Sigue los pasos en orden. Los recuadros grises se escriben tal cual y se termina con Enter.

> **Antes de capturar datos reales:** completa el paso 7 (probar la restauración).

## Qué necesitas a la mano

- La mini PC, teclado, monitor, cable de red y una memoria USB.
- Otra computadora (tu laptop) en la misma red.
- Acceso a Cloudflare, a tu cuenta de Google y a GitHub.
- El token del túnel de Cloudflare (Zero Trust → Networks → Tunnels).
- Papel y un sobre para las contraseñas.

## 1. BIOS

Enciende la mini PC y presiona `Supr` o `F2` (según la marca). Activa:

- **Virtualización**: "Intel Virtualization Technology" (VT-x) y "VT-d".
- **Encender tras un apagón**: "Restore on AC Power Loss" = **Power On**.
- **TPM**: "TPM 2.0", "Intel PTT" o "Security Device" = Enabled.
- **Secure Boot** = Enabled.
- Pon una **contraseña de BIOS** y anótala en el sobre.

Después de instalar Ubuntu, vuelve y desactiva el arranque desde USB.

## 2. Instalar Ubuntu Server 24.04

1. Descarga Ubuntu Server 24.04 y grábalo en la USB (con balenaEtcher o Rufus).
2. Arranca desde la USB.
3. En el disco elige "Use an entire disk", deja marcado "Set up this disk as an LVM group" y marca **"Encrypt the LVM group with LUKS"**.
4. Escribe la frase de cifrado. **Anótala en el sobre.** Sin ella no hay forma de abrir el disco.
5. En el resumen del disco, edita `ubuntu-lv` y ponle todo el espacio disponible (el instalador suele usar solo una parte).
6. Marca **"Install OpenSSH server"**.
7. No marques ningún "snap" adicional (tampoco Docker).
8. Al terminar, reinicia y quita la USB.

Desde tu laptop ya puedes entrar (cambia usuario e IP):

```bash
ssh gustavo@192.168.1.50
```

En tu módem conviene "reservar" esa IP para la mini PC.

### Que el disco se abra solo al encender (TPM)

Sin esto, después de cada apagón alguien tiene que escribir la frase en la mini PC.

```bash
sudo apt update
sudo apt install -y clevis clevis-luks clevis-tpm2 clevis-initramfs
lsblk -f
```

Busca el renglón que diga `crypto_LUKS` (por ejemplo `nvme0n1p3`) y úsalo aquí:

```bash
sudo clevis luks bind -d /dev/nvme0n1p3 tpm2 '{"pcr_bank":"sha256","pcr_ids":"7"}'
sudo update-initramfs -u -k all
sudo reboot
```

Debe encender sin pedir nada. La frase sigue funcionando: **no la tires**.

**Qué protege y qué no (léelo):**

- **Sí:** si sacan el disco, lo venden o tiras el equipo viejo, los datos no se pueden leer.
- **Sí, a medias:** si se roban la mini PC completa, al encenderla verán la pantalla de acceso y no tu información.
- **No:** un ladrón con conocimientos y el equipo completo **puede** llegar a los datos, porque el disco se abre solo. El TPM no es una caja fuerte.
- Si prefieres protección real contra robo, no hagas este paso: tendrás que escribir la frase en cada encendido.

Si un día vuelve a pedir la frase (suele pasar tras actualizar la BIOS), escríbela y luego:

```bash
sudo clevis luks list -d /dev/nvme0n1p3
sudo clevis luks regen -d /dev/nvme0n1p3 -s 1
```

(el `1` es el número que muestre el primer comando).

## 3. Descargar el sistema

El repositorio es privado. Crea una llave para que la mini PC solo pueda **leerlo**:

```bash
sudo ssh-keygen -t ed25519 -f /root/.ssh/id_ed25519 -N ""
sudo cat /root/.ssh/id_ed25519.pub
```

Copia el renglón que aparece. En GitHub: repositorio → Settings → Deploy keys → Add deploy key.
Pégalo y **no** marques "Allow write access". Luego:

```bash
sudo git clone --branch local-sin-supabase git@github.com:JGRAM96/construcasaERP.git /opt/construcasa
```

(Si pregunta "Are you sure you want to continue connecting?", escribe `yes`.
Cuando esta versión pase a la rama principal, se usa sin `--branch local-sin-supabase`.)

## 4. Instalar

```bash
cd /opt/construcasa
sudo bash deploy/install.sh
```

Te va a preguntar:

1. **Correo del primer administrador**: el tuyo, el mismo autorizado en Cloudflare Access.
2. **Contraseña de respaldos anteriores**: en una instalación nueva, solo Enter.
3. **Token del túnel**: pégalo (no se ve mientras lo pegas; es normal).
4. Al final muestra la **contraseña del respaldo**. Anótala en papel y en tu gestor de contraseñas, **fuera de la mini PC**. Sin ella las copias no sirven.

Puedes repetir `install.sh` cuantas veces quieras: no cambia las claves ya creadas.

Importante:

- Si el mismo túnel está corriendo en otra máquina, apágalo allá. Si no, Cloudflare repartirá las visitas entre las dos.
- El túnel debe apuntar a `http://proxy:80`.
- En Cloudflare Access, la aplicación debe cubrir **todo** el dominio, sin reglas "Bypass".

## 5. Conectar Google Drive

### 5.1 Crear tu propia "llave" de Google (una sola vez)

La llave compartida de rclone se está retirando, así que necesitas la tuya.

1. Entra a <https://console.cloud.google.com> y crea un proyecto ("respaldos-construcasa").
2. "APIs y servicios" → Biblioteca → **Google Drive API** → Habilitar.
3. "Pantalla de consentimiento de OAuth": tipo **Externo**; pon el nombre y tu correo.
4. "Credenciales" → Crear credenciales → ID de cliente de OAuth → **App de escritorio**. Copia el **ID** y el **secreto**.
5. En la pantalla de consentimiento presiona **Publicar app**. Si la dejas en "Prueba", la conexión caduca cada 7 días.

Las instrucciones oficiales, por si Google cambió los menús: <https://rclone.org/drive/#making-your-own-client-id>

### 5.2 Conectar

Desde tu laptop, abre una conexión especial (deja la ventana abierta):

```bash
ssh -L 53682:127.0.0.1:53682 gustavo@192.168.1.50
```

Y ahí:

```bash
sudo rclone config
```

Responde:

- `n` (nuevo remoto)
- nombre: `drive`
- tipo: `drive`
- client_id y client_secret: los del paso 5.1
- permiso (scope): **`drive.file`** (rclone solo ve lo que él mismo crea)
- las demás preguntas: Enter
- "Use auto config?": `y`. Abre en el navegador de tu laptop el enlace que aparece y autoriza. Si avisa "app no verificada", es tu propia app: continúa.
- "Shared Drive?": `n`
- confirma con `y` y sal con `q`

Termina con:

```bash
cd /opt/construcasa
sudo bash deploy/install.sh
```

Esta vez crea el primer respaldo y activa el respaldo diario.

## 6. Revisar que todo esté bien

```bash
sudo bash /opt/construcasa/deploy/estado.sh
```

Todo debe decir **BIEN**. También se muestra solo cada vez que entras por SSH.
Avisa si el respaldo tiene más de 26 horas o el disco pasa de 70 %.
**El sistema no te manda correos**: tienes que mirar. Hazlo una vez por semana.

El respaldo también **falla** si la base menciona un archivo (un contrato, un INE) que ya no está en el disco.
Guarda lo que hay, pero no lo cuenta como éxito ni borra copias viejas. Suele ser un disco desconectado;
si el archivo se perdió, recupéralo de una copia anterior antes de que pase mucho tiempo.

Respaldo manual cuando quieras:

```bash
sudo bash /opt/construcasa/deploy/respaldo.sh
```

El respaldo automático es a las 3:10 a.m. Si la mini PC estaba apagada, se hace al encender.
Se guardan 7 copias diarias, 5 semanales y 12 mensuales.

## 7. Probar la restauración (al instalar y cada mes)

Pon un recordatorio mensual en tu calendario.

```bash
sudo bash /opt/construcasa/deploy/probar-restauracion.sh
```

No toca tus datos. Debe terminar en **PRUEBA CORRECTA**. Si no, atiéndelo ese mismo día.

## 8. Dar de alta a un usuario

Son **dos** lugares:

1. **Cloudflare** (deja llegar a la puerta): Zero Trust → Access → Applications → la aplicación → Policies → en "Include → Emails" agrega su correo → Guardar.
2. **El ERP** (deja entrar): Configuración → Usuarios → invitar su correo y elegir el rol.

Los roles:

- **owner** (dueño): quien crea la empresa, normalmente tú. Puede todo; no se puede eliminar ni cambiar de rol, y no se asigna por invitación.
- **admin** (en pantalla "Administrativo"): acceso amplio: configuración, usuarios y permisos.
- **residente** (residente de obra): asistencia, estimaciones y parte del personal, en sus obras.
- **compras**: pedidos, proveedores y aprobaciones de compra.

De inicio, los documentos del trabajador (INE, NSS, constancia fiscal, contratos firmados, CURP y sueldo)
solo los ven owner y admin. Los permisos se ajustan en Configuración → Permisos.

La persona abre <https://obras.construcasaarquitectos.com>, escribe su correo, recibe un código de Cloudflare y entra. No hay contraseñas.
La invitación vence en 7 días; si no entró a tiempo, invítala otra vez.

## 9. Quitar a un usuario

También son **dos** lados, y en este orden:

1. **El ERP**: Configuración → Usuarios → eliminar al usuario. Si tiene una invitación pendiente, cancélala.
2. **Cloudflare**: quita su correo de la política.
3. **Cloudflare**, para cerrar la sesión que tenga abierta: Zero Trust → Users → busca su correo → **Revoke**.

## Actualizar

```bash
sudo bash /opt/construcasa/deploy/update.sh
```

Primero respalda. Si el respaldo falla, no actualiza nada.
Si la versión nueva no arranca bien, regresa sola a la anterior. Si además alcanzó a cambiar la base de datos,
te muestra el comando exacto para restaurar el respaldo recién hecho: cópialo antes de cerrar la ventana.

## Volver a un respaldo anterior

Úsalo si se borró o dañó información. **Lo capturado después de la copia dejará de verse.** Avisa a los usuarios.

```bash
sudo bash /opt/construcasa/deploy/restore.sh --lista
sudo bash /opt/construcasa/deploy/restore.sh            # la más reciente
sudo bash /opt/construcasa/deploy/restore.sh abc12345   # una concreta de la lista
```

Te pide escribir `RESTAURAR`. Antes respalda cómo está todo ahora, y prepara y revisa todo antes de cambiar nada.
Si algo falla a la mitad, regresa como estaba. Lo que había antes queda guardado en la base
`construcasa_anterior_FECHA` y en `/srv/construcasa/files/.anterior-FECHA`; no se borra solo y ocupa disco.
Sin indicar cuál, elige la copia completa más reciente: no las hechas justo antes de restaurar, ni las de un
sistema sin usuarios, ni las marcadas `incompleta`.
Si ese respaldo previo falla porque el sistema está muy dañado, agrega `--sin-respaldo-previo`.

## Si la mini PC se muere o se la roban

En una máquina nueva:

1. Haz los pasos 1 a 4. Cuando pregunte por la **contraseña de respaldos anteriores**, pégala.
2. Conecta Drive (paso 5.2) y ejecuta `sudo bash deploy/install.sh`.
3. `sudo bash deploy/restore.sh`
4. Si fue robo: cambia el token del túnel en Cloudflare, quita el acceso de rclone en tu cuenta de Google (Seguridad → Conexiones con apps de terceros) y vuelve a conectarlo en la máquina nueva. Borra en GitHub la Deploy key vieja.

## Si no enciende o no se puede entrar

Revisa en este orden:

1. ¿Tiene luz? Prueba otro contacto y revisa el cargador.
2. Conecta monitor y teclado. ¿Pide la frase de cifrado? Escríbela (ver "TPM").
3. ¿Hay internet en la oficina o casa? ¿Está el cable de red?
4. Entra por SSH y ejecuta `sudo bash /opt/construcasa/deploy/estado.sh`.
5. Si un servicio dice APAGADO:
   ```bash
   cd /opt/construcasa/deploy
   sudo docker compose up -d
   sudo docker compose logs --tail=100 api
   ```
6. Si no responde nada: apágala 30 segundos y enciéndela.
7. Si el equipo está muerto, sigue "Si la mini PC se muere".

No borres volúmenes ni carpetas "para probar", y nunca ejecutes `docker compose down -v`: borra la base de datos.

## Segunda persona para emergencias

Elige a alguien de confianza y déjale un sobre cerrado, fuera de donde está la mini PC, con:

- la contraseña del respaldo,
- la frase de cifrado del disco y la contraseña de BIOS,
- cómo entrar a Google (Drive), Cloudflare y GitHub (o quién puede recuperarlos),
- esta guía impresa.

Que haga contigo una prueba (paso 7) al menos una vez.

## Claude va aparte

Claude **no** corre en el mismo sistema que el ERP: va en una **máquina virtual aparte** (por ejemplo con KVM/libvirt y su red por defecto). Esa máquina virtual:

- no tiene carpetas compartidas con la mini PC (en particular, nada de `/srv/construcasa`);
- no tiene copia de `deploy/.env` ni de `rclone.conf`;
- no tiene acceso al socket de Docker (`/var/run/docker.sock`);
- no tiene llaves SSH para entrar a la mini PC.

`install.sh` bloquea en el cortafuegos la red por defecto de esas máquinas (`192.168.122.0/24`).
Si usas otro programa o una red "puente", ese bloqueo no aplica: avísalo antes.
No agregues ningún usuario de Claude al grupo `docker` ni a `sudo` en la mini PC.

## Referencia técnica

- Servicios: `db` (PostgreSQL 17), `api`, `web`, `proxy` (Caddy), `tunnel`. Ninguno publica puertos.
- Archivos: `/srv/construcasa/files` (dueño: usuario 10001, el de la API).
- Configuración y claves: `/opt/construcasa/deploy/.env` (solo root). Ejemplo en `.env.example`.
- Estado de respaldos: `/var/lib/construcasa/estado`. Registro: `sudo journalctl -u construcasa-respaldo`.
- El cortafuegos admite SSH solo desde direcciones de red local.
- Nómina apagada. Para activarla: `MODULE_PAYROLL=true` en `.env` y `sudo docker compose up -d --build` dentro de `deploy/`.
