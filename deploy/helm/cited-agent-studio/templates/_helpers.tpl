{{- define "cited-agent-studio.labels" -}}
app.kubernetes.io/part-of: cited-agent-studio
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
environment: {{ .Values.global.environment | quote }}
{{- end -}}

{{- define "cited-agent-studio.secretName" -}}
{{- if .Values.secrets.create -}}
{{ printf "%s-secrets" .Release.Name }}
{{- else -}}
{{ .Values.secrets.existingSecretName }}
{{- end -}}
{{- end -}}
