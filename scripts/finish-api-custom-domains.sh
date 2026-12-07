#!/usr/bin/env bash
# Run AFTER ACM certs are ISSUED (DNS validation CNAMEs added in registro.br).
# Creates API Gateway custom domains + mappings and prints the final api CNAME targets.
set -euo pipefail

REGION=us-east-1
CERT_RELATORIOS=arn:aws:acm:us-east-1:164704185653:certificate/e0917197-6fbc-45de-a0d2-4d6120ef2b72
CERT_ESTOQUE=arn:aws:acm:us-east-1:164704185653:certificate/fc4c770e-e7ce-42f0-b3cf-0aa003b53e61
API_RELATORIOS=j8ie1rdt8l
API_ESTOQUE=boigdzi4se

for arn in "$CERT_RELATORIOS" "$CERT_ESTOQUE"; do
  status=$(aws acm describe-certificate --certificate-arn "$arn" --region "$REGION" --query 'Certificate.Status' --output text)
  echo "$arn -> $status"
  if [[ "$status" != "ISSUED" ]]; then
    echo "Certificate not ISSUED yet. Add ACM validation CNAMEs in registro.br and retry."
    exit 1
  fi
done

create_or_get_domain() {
  local domain="$1"
  local cert_arn="$2"
  if aws apigatewayv2 get-domain-name --domain-name "$domain" --region "$REGION" >/dev/null 2>&1; then
    echo "Domain already exists: $domain"
  else
    aws apigatewayv2 create-domain-name \
      --domain-name "$domain" \
      --domain-name-configurations "CertificateArn=$cert_arn,EndpointType=REGIONAL,SecurityPolicy=TLS_1_2" \
      --region "$REGION" >/dev/null
    echo "Created domain: $domain"
  fi
}

ensure_mapping() {
  local domain="$1"
  local api_id="$2"
  local existing
  existing=$(aws apigatewayv2 get-api-mappings --domain-name "$domain" --region "$REGION" --query 'Items[0].ApiMappingId' --output text 2>/dev/null || true)
  if [[ -n "$existing" && "$existing" != "None" ]]; then
    echo "Mapping already exists for $domain ($existing)"
  else
    aws apigatewayv2 create-api-mapping \
      --domain-name "$domain" \
      --api-id "$api_id" \
      --stage '$default' \
      --region "$REGION" >/dev/null
    echo "Created mapping $domain -> $api_id (\$default)"
  fi
}

create_or_get_domain api.relatoriosbiosafepest.com.br "$CERT_RELATORIOS"
create_or_get_domain api.estoquegalpex.com.br "$CERT_ESTOQUE"
ensure_mapping api.relatoriosbiosafepest.com.br "$API_RELATORIOS"
ensure_mapping api.estoquegalpex.com.br "$API_ESTOQUE"

echo
echo "=== Add these CNAMEs in registro.br (API apontamento) ==="
aws apigatewayv2 get-domain-name --domain-name api.relatoriosbiosafepest.com.br --region "$REGION" \
  --query "DomainNameConfigurations[0].{Host:'api',Target:ApiGatewayDomainName}" --output table
aws apigatewayv2 get-domain-name --domain-name api.estoquegalpex.com.br --region "$REGION" \
  --query "DomainNameConfigurations[0].{Host:'api',Target:ApiGatewayDomainName}" --output table

echo
echo "Then redeploy Amplify apps so VITE_API_URL is baked into the build:"
echo "  aws amplify start-job --app-id d3ek74z6qxpfzv --branch-name production --job-type RELEASE --region $REGION"
echo "  aws amplify start-job --app-id d7lqnrmx32cv3 --branch-name production --job-type RELEASE --region $REGION"
