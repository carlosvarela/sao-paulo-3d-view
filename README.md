# São Paulo 3D View

Uma cena 3D interativa da região da Berrini, em São Paulo, com o escritório da DocuSign no Tower Bridge Corporate em destaque. O projeto é uma edição localizada inspirada em [Perth · Synthetic Reality](https://github.com/elcronos/perth-synthetic-reality).

## Abrir a cena

Inicie um servidor HTTP na raiz do repositório:

```sh
python3 -m http.server 8080
```

Abra <http://127.0.0.1:8080/>. Arraste a cena para orbitar, use a roda do mouse ou o gesto de pinça para aproximar, escolha outro ponto de vista e pressione Espaço para pausar ou retomar.

## Localização e dados

O ponto central é o Tower Bridge Corporate, na Avenida Jornalista Roberto Marinho, 85, Cidade Monções, São Paulo. A DocuSign identifica esse endereço em seus [termos de serviço no Brasil](https://www.docusign.com/legal/terms-and-conditions/msa/br) e em sua [página brasileira de contato](https://www.docusign.com/pt-br/quem-somos/contato). A posição usada para a cena é -23.6115854, -46.6969299.

`scene.json` foi derivado de um recorte da API do OpenStreetMap obtido em 13 de dezembro de 2026. Ele contém contornos de edifícios, vias, áreas verdes e água. Consulte `credits.txt` para atribuição e licença. As alturas mapeadas são usadas quando existem; edifícios sem altura recebem uma estimativa por pavimentos ou uma altura visual padrão. O Tower Bridge Corporate tem 24 pavimentos mapeados; a cena usa 95 m como estimativa visual. O terreno é plano e as fachadas são representações volumétricas, não modelos arquitetônicos verificados.

Para gerar o arquivo novamente com um recorte atualizado, use a mesma área geográfica e execute:

```sh
curl -L 'https://api.openstreetmap.org/api/0.6/map?bbox=-46.716,-23.629,-46.678,-23.594' -o /tmp/sao-paulo.osm
python3 build_scene.py /tmp/sao-paulo.osm
```

A base derivada é disponibilizada sob ODbL 1.0. Mantenha a atribuição do OpenStreetMap e os avisos de `credits.txt` em cópias públicas.

Esta é uma visualização comunitária e não é um site oficial da DocuSign.
