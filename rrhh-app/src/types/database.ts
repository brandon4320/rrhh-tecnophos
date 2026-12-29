// ============================================================
// Tipos generados desde la base de datos Supabase.
// NO editar a mano. Regenerar con:
//   (MCP) generate_typescript_types  ó
//   supabase gen types typescript --project-id feccpqcmwtsnbhnnhqwg
// ============================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      auditoria: {
        Row: {
          accion: string
          cambios: Json | null
          datos: Json | null
          empresa_id: string | null
          etiqueta: string | null
          id: number
          ocurrido_en: string
          ref: Json | null
          registro_id: string | null
          tabla: string
          usuario_id: string | null
          usuario_nombre: string | null
        }
        Insert: {
          accion: string
          cambios?: Json | null
          datos?: Json | null
          empresa_id?: string | null
          etiqueta?: string | null
          id?: never
          ocurrido_en?: string
          ref?: Json | null
          registro_id?: string | null
          tabla: string
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Update: {
          accion?: string
          cambios?: Json | null
          datos?: Json | null
          empresa_id?: string | null
          etiqueta?: string | null
          id?: never
          ocurrido_en?: string
          ref?: Json | null
          registro_id?: string | null
          tabla?: string
          usuario_id?: string | null
          usuario_nombre?: string | null
        }
        Relationships: []
      }
      claves_ia: {
        Row: {
          created_at: string
          hash: string
          id: string
          nombre: string
          prefijo: string
          revocada_at: string | null
          ultimo_uso_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          hash: string
          id?: string
          nombre: string
          prefijo: string
          revocada_at?: string | null
          ultimo_uso_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          hash?: string
          id?: string
          nombre?: string
          prefijo?: string
          revocada_at?: string | null
          ultimo_uso_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      archivos: {
        Row: {
          certificado_id: string | null
          id: string
          mime_type: string | null
          nombre: string
          path: string
          size_bytes: number | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        Insert: {
          certificado_id?: string | null
          id?: string
          mime_type?: string | null
          nombre: string
          path: string
          size_bytes?: number | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          certificado_id?: string | null
          id?: string
          mime_type?: string | null
          nombre?: string
          path?: string
          size_bytes?: number | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "archivos_certificado_id_fkey"
            columns: ["certificado_id"]
            isOneToOne: false
            referencedRelation: "certificados"
            referencedColumns: ["id"]
          },
        ]
      }
      certificados: {
        Row: {
          alerta_dias: number | null
          categoria: string | null
          created_at: string | null
          empleado_id: string | null
          empresa_id: string | null
          equipo_id: string | null
          fecha_emision: string | null
          fecha_vencimiento: string | null
          id: string
          notas: string | null
          numero_documento: string | null
          tipo_id: string | null
          tipo_nombre_custom: string | null
          updated_at: string | null
          vehiculo_id: string | null
        }
        Insert: {
          alerta_dias?: number | null
          categoria?: string | null
          created_at?: string | null
          empleado_id?: string | null
          empresa_id?: string | null
          equipo_id?: string | null
          fecha_emision?: string | null
          fecha_vencimiento?: string | null
          id?: string
          notas?: string | null
          numero_documento?: string | null
          tipo_id?: string | null
          tipo_nombre_custom?: string | null
          updated_at?: string | null
          vehiculo_id?: string | null
        }
        Update: {
          alerta_dias?: number | null
          categoria?: string | null
          created_at?: string | null
          empleado_id?: string | null
          empresa_id?: string | null
          equipo_id?: string | null
          fecha_emision?: string | null
          fecha_vencimiento?: string | null
          id?: string
          notas?: string | null
          numero_documento?: string | null
          tipo_id?: string | null
          tipo_nombre_custom?: string | null
          updated_at?: string | null
          vehiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificados_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificados_equipo_id_fkey"
            columns: ["equipo_id"]
            isOneToOne: false
            referencedRelation: "equipos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificados_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "tipos_certificado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificados_vehiculo_id_fkey"
            columns: ["vehiculo_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      config: {
        Row: {
          clave: string
          updated_at: string | null
          valor: string
        }
        Insert: {
          clave: string
          updated_at?: string | null
          valor: string
        }
        Update: {
          clave?: string
          updated_at?: string | null
          valor?: string
        }
        Relationships: []
      }
      documentos_mensuales: {
        Row: {
          carpeta: string
          clave_externa: string | null
          created_at: string
          empresa_id: string
          id: string
          mime_type: string | null
          nombre_archivo: string
          notas: string | null
          origen: string
          path: string
          periodo: string
          size_bytes: number | null
          uploaded_by: string | null
        }
        Insert: {
          carpeta?: string
          clave_externa?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          mime_type?: string | null
          nombre_archivo: string
          notas?: string | null
          origen?: string
          path: string
          periodo: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Update: {
          carpeta?: string
          clave_externa?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          mime_type?: string | null
          nombre_archivo?: string
          notas?: string | null
          origen?: string
          path?: string
          periodo?: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documentos_mensuales_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empleados: {
        Row: {
          activo: boolean | null
          apellido: string | null
          base_sueldos: string | null
          created_at: string | null
          cuil: string | null
          email: string | null
          empresa_id: string | null
          id: string
          legajo: number | null
          nombre: string
          recibo_reservado: boolean
          recibo_oculto_prfv: boolean
          sector: string | null
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          apellido?: string | null
          base_sueldos?: string | null
          created_at?: string | null
          cuil?: string | null
          email?: string | null
          empresa_id?: string | null
          id?: string
          legajo?: number | null
          nombre: string
          recibo_reservado?: boolean
          recibo_oculto_prfv?: boolean
          sector?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          apellido?: string | null
          base_sueldos?: string | null
          created_at?: string | null
          cuil?: string | null
          email?: string | null
          empresa_id?: string | null
          id?: string
          legajo?: number | null
          nombre?: string
          recibo_reservado?: boolean
          recibo_oculto_prfv?: boolean
          sector?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "empleados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa_modulos: {
        Row: {
          empresa_id: string
          habilitado: boolean | null
          modulo: string
        }
        Insert: {
          empresa_id: string
          habilitado?: boolean | null
          modulo: string
        }
        Update: {
          empresa_id?: string
          habilitado?: boolean | null
          modulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresa_modulos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          color: string | null
          created_at: string | null
          id: string
          nombre: string
          slug: string
        }
        Insert: {
          color?: string | null
          created_at?: string | null
          id?: string
          nombre: string
          slug: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          id?: string
          nombre?: string
          slug?: string
        }
        Relationships: []
      }
      limpieza_areas: {
        Row: {
          activo: boolean | null
          created_at: string | null
          frecuencia: string | null
          id: string
          nombre: string
          prioridad: string
          tipo: string
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          created_at?: string | null
          frecuencia?: string | null
          id?: string
          nombre: string
          prioridad?: string
          tipo: string
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          created_at?: string | null
          frecuencia?: string | null
          id?: string
          nombre?: string
          prioridad?: string
          tipo?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      limpieza_asignaciones: {
        Row: {
          area_id: string
          created_at: string | null
          created_by: string | null
          estado: string
          fecha: string
          id: string
          notas: string | null
          personal_id: string
          updated_at: string | null
        }
        Insert: {
          area_id: string
          created_at?: string | null
          created_by?: string | null
          estado?: string
          fecha: string
          id?: string
          notas?: string | null
          personal_id: string
          updated_at?: string | null
        }
        Update: {
          area_id?: string
          created_at?: string | null
          created_by?: string | null
          estado?: string
          fecha?: string
          id?: string
          notas?: string | null
          personal_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "limpieza_asignaciones_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "limpieza_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "limpieza_asignaciones_personal_id_fkey"
            columns: ["personal_id"]
            isOneToOne: false
            referencedRelation: "limpieza_personal"
            referencedColumns: ["id"]
          },
        ]
      }
      limpieza_asistencia: {
        Row: {
          confirmado_at: string | null
          confirmado_por: string | null
          created_at: string | null
          created_by: string | null
          cubre_a: string | null
          estado: string
          fecha: string
          horas_extra: number | null
          id: string
          observaciones: string | null
          personal_id: string
          updated_at: string | null
        }
        Insert: {
          confirmado_at?: string | null
          confirmado_por?: string | null
          created_at?: string | null
          created_by?: string | null
          cubre_a?: string | null
          estado?: string
          fecha: string
          horas_extra?: number | null
          id?: string
          observaciones?: string | null
          personal_id: string
          updated_at?: string | null
        }
        Update: {
          confirmado_at?: string | null
          confirmado_por?: string | null
          created_at?: string | null
          created_by?: string | null
          cubre_a?: string | null
          estado?: string
          fecha?: string
          horas_extra?: number | null
          id?: string
          observaciones?: string | null
          personal_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "limpieza_asistencia_cubre_a_fkey"
            columns: ["cubre_a"]
            isOneToOne: false
            referencedRelation: "limpieza_personal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "limpieza_asistencia_personal_id_fkey"
            columns: ["personal_id"]
            isOneToOne: false
            referencedRelation: "limpieza_personal"
            referencedColumns: ["id"]
          },
        ]
      }
      limpieza_consumible_mov: {
        Row: {
          consumible_id: string
          created_at: string | null
          created_by: string | null
          id: string
          notas: string | null
          pct_anterior: number | null
          pct_nuevo: number | null
          tipo: string | null
        }
        Insert: {
          consumible_id: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          notas?: string | null
          pct_anterior?: number | null
          pct_nuevo?: number | null
          tipo?: string | null
        }
        Update: {
          consumible_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          notas?: string | null
          pct_anterior?: number | null
          pct_nuevo?: number | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "limpieza_consumible_mov_consumible_id_fkey"
            columns: ["consumible_id"]
            isOneToOne: false
            referencedRelation: "limpieza_consumibles"
            referencedColumns: ["id"]
          },
        ]
      }
      limpieza_consumibles: {
        Row: {
          activo: boolean | null
          created_at: string | null
          id: string
          minimo_pct: number
          nombre: string
          provee: string | null
          stock_pct: number
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          created_at?: string | null
          id?: string
          minimo_pct?: number
          nombre: string
          provee?: string | null
          stock_pct?: number
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          created_at?: string | null
          id?: string
          minimo_pct?: number
          nombre?: string
          provee?: string | null
          stock_pct?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      limpieza_cronograma: {
        Row: {
          area_id: string
          created_at: string | null
          created_by: string | null
          dia: number
          id: string
          personal_id: string
          semana: string
          turno: string | null
          updated_at: string | null
        }
        Insert: {
          area_id: string
          created_at?: string | null
          created_by?: string | null
          dia: number
          id?: string
          personal_id: string
          semana: string
          turno?: string | null
          updated_at?: string | null
        }
        Update: {
          area_id?: string
          created_at?: string | null
          created_by?: string | null
          dia?: number
          id?: string
          personal_id?: string
          semana?: string
          turno?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "limpieza_cronograma_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "limpieza_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "limpieza_cronograma_personal_id_fkey"
            columns: ["personal_id"]
            isOneToOne: false
            referencedRelation: "limpieza_personal"
            referencedColumns: ["id"]
          },
        ]
      }
      limpieza_feedback: {
        Row: {
          area_id: string | null
          cerrado_at: string | null
          created_at: string | null
          created_by: string | null
          descripcion: string
          estado: string
          evidencia_url: string | null
          fecha: string | null
          id: string
          prioridad: string
          registrado_por: string | null
          respuesta_adc: string | null
          sector: string | null
          tipo: string
          updated_at: string | null
        }
        Insert: {
          area_id?: string | null
          cerrado_at?: string | null
          created_at?: string | null
          created_by?: string | null
          descripcion: string
          estado?: string
          evidencia_url?: string | null
          fecha?: string | null
          id?: string
          prioridad?: string
          registrado_por?: string | null
          respuesta_adc?: string | null
          sector?: string | null
          tipo?: string
          updated_at?: string | null
        }
        Update: {
          area_id?: string | null
          cerrado_at?: string | null
          created_at?: string | null
          created_by?: string | null
          descripcion?: string
          estado?: string
          evidencia_url?: string | null
          fecha?: string | null
          id?: string
          prioridad?: string
          registrado_por?: string | null
          respuesta_adc?: string | null
          sector?: string | null
          tipo?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "limpieza_feedback_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "limpieza_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      limpieza_tiempos: {
        Row: {
          area_id: string | null
          created_at: string | null
          created_by: string | null
          duracion_min: number | null
          estado: string
          fecha: string
          fin: string | null
          id: string
          inicio: string | null
          notas: string | null
          personal_id: string
          updated_at: string | null
          validado_por: string | null
        }
        Insert: {
          area_id?: string | null
          created_at?: string | null
          created_by?: string | null
          duracion_min?: number | null
          estado?: string
          fecha: string
          fin?: string | null
          id?: string
          inicio?: string | null
          notas?: string | null
          personal_id: string
          updated_at?: string | null
          validado_por?: string | null
        }
        Update: {
          area_id?: string | null
          created_at?: string | null
          created_by?: string | null
          duracion_min?: number | null
          estado?: string
          fecha?: string
          fin?: string | null
          id?: string
          inicio?: string | null
          notas?: string | null
          personal_id?: string
          updated_at?: string | null
          validado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "limpieza_tiempos_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "limpieza_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "limpieza_tiempos_personal_id_fkey"
            columns: ["personal_id"]
            isOneToOne: false
            referencedRelation: "limpieza_personal"
            referencedColumns: ["id"]
          },
        ]
      }
      limpieza_personal: {
        Row: {
          activo: boolean | null
          apellido: string | null
          created_at: string | null
          funcion: string | null
          id: string
          nombre: string
          telefono: string | null
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          apellido?: string | null
          created_at?: string | null
          funcion?: string | null
          id?: string
          nombre: string
          telefono?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          apellido?: string | null
          created_at?: string | null
          funcion?: string | null
          id?: string
          nombre?: string
          telefono?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      limpieza_reportes: {
        Row: {
          created_at: string | null
          created_by: string | null
          dotacion_planificada: number | null
          dotacion_presente: number | null
          estado_consumibles: string | null
          fecha: string
          firmado_at: string | null
          firmado_por: string | null
          id: string
          incidencias: string | null
          observaciones: string | null
          tareas_resumen: Json | null
          turno_fin: string | null
          turno_inicio: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          dotacion_planificada?: number | null
          dotacion_presente?: number | null
          estado_consumibles?: string | null
          fecha: string
          firmado_at?: string | null
          firmado_por?: string | null
          id?: string
          incidencias?: string | null
          observaciones?: string | null
          tareas_resumen?: Json | null
          turno_fin?: string | null
          turno_inicio?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          dotacion_planificada?: number | null
          dotacion_presente?: number | null
          estado_consumibles?: string | null
          fecha?: string
          firmado_at?: string | null
          firmado_por?: string | null
          id?: string
          incidencias?: string | null
          observaciones?: string | null
          tareas_resumen?: Json | null
          turno_fin?: string | null
          turno_inicio?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      perfiles: {
        Row: {
          created_at: string | null
          empresa_acceso: string | null
          id: string
          nombre: string | null
          agro_empresas: string[] | null
          recibos_empresas: string[] | null
          rol: string | null
          ve_accesos: boolean
          ve_recibos: boolean
        }
        Insert: {
          created_at?: string | null
          empresa_acceso?: string | null
          id: string
          nombre?: string | null
          agro_empresas?: string[] | null
          recibos_empresas?: string[] | null
          rol?: string | null
          ve_accesos?: boolean
          ve_recibos?: boolean
        }
        Update: {
          created_at?: string | null
          empresa_acceso?: string | null
          id?: string
          nombre?: string | null
          agro_empresas?: string[] | null
          recibos_empresas?: string[] | null
          rol?: string | null
          ve_accesos?: boolean
          ve_recibos?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "perfiles_empresa_acceso_fkey"
            columns: ["empresa_acceso"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      sectores: {
        Row: {
          empresa_id: string | null
          id: string
          nombre: string
        }
        Insert: {
          empresa_id?: string | null
          id?: string
          nombre: string
        }
        Update: {
          empresa_id?: string | null
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "sectores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      activo_secciones: {
        Row: {
          created_at: string | null
          empresa_id: string | null
          id: string
          nombre: string
        }
        Insert: {
          created_at?: string | null
          empresa_id?: string | null
          id?: string
          nombre: string
        }
        Update: {
          created_at?: string | null
          empresa_id?: string | null
          id?: string
          nombre?: string
        }
        Relationships: [
          {
            foreignKeyName: "activo_secciones_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      equipos: {
        Row: {
          activo: boolean | null
          anio: number | null
          categoria: string
          combustible: string | null
          created_at: string | null
          descripcion: string | null
          dominio: string | null
          empresa_id: string | null
          horometro: number | null
          horometro_actualizado_at: string | null
          id: string
          marca: string | null
          modelo: string | null
          nombre: string
          numero_motor: string | null
          numero_serie: string | null
          tipo: string | null
          titularidad: string | null
          ubicacion: string | null
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          anio?: number | null
          categoria?: string
          combustible?: string | null
          created_at?: string | null
          descripcion?: string | null
          dominio?: string | null
          empresa_id?: string | null
          horometro?: number | null
          horometro_actualizado_at?: string | null
          id?: string
          marca?: string | null
          modelo?: string | null
          nombre: string
          numero_motor?: string | null
          numero_serie?: string | null
          tipo?: string | null
          titularidad?: string | null
          ubicacion?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          anio?: number | null
          categoria?: string
          combustible?: string | null
          created_at?: string | null
          descripcion?: string | null
          dominio?: string | null
          empresa_id?: string | null
          horometro?: number | null
          horometro_actualizado_at?: string | null
          id?: string
          marca?: string | null
          modelo?: string | null
          nombre?: string
          numero_motor?: string | null
          numero_serie?: string | null
          tipo?: string | null
          titularidad?: string | null
          ubicacion?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      firmas_empleado: {
        Row: {
          actualizada_at: string
          alto: number | null
          ancho: number | null
          created_at: string
          empleado_id: string
          id: string
          path: string
        }
        Insert: {
          actualizada_at?: string
          alto?: number | null
          ancho?: number | null
          created_at?: string
          empleado_id: string
          id?: string
          path: string
        }
        Update: {
          actualizada_at?: string
          alto?: number | null
          ancho?: number | null
          created_at?: string
          empleado_id?: string
          id?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "firmas_empleado_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: true
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      recibo_tokens: {
        Row: {
          bloqueado_hasta: string | null
          created_at: string
          empleado_id: string
          id: string
          intentos: number
          revocado: boolean
          token_hash: string
          ultimo_uso_at: string | null
          vence_at: string
        }
        Insert: {
          bloqueado_hasta?: string | null
          created_at?: string
          empleado_id: string
          id?: string
          intentos?: number
          revocado?: boolean
          token_hash: string
          ultimo_uso_at?: string | null
          vence_at: string
        }
        Update: {
          bloqueado_hasta?: string | null
          created_at?: string
          empleado_id?: string
          id?: string
          intentos?: number
          revocado?: boolean
          token_hash?: string
          ultimo_uso_at?: string | null
          vence_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recibo_tokens_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      recibo_mails: {
        Row: {
          asunto: string | null
          created_at: string
          destinatario: string
          dia: string
          empleado_id: string
          error: string | null
          estado: string
          id: string
          recibos: Json
          tipo: string
          token_id: string | null
        }
        Insert: {
          asunto?: string | null
          created_at?: string
          destinatario: string
          dia?: string
          empleado_id: string
          error?: string | null
          estado?: string
          id?: string
          recibos?: Json
          tipo: string
          token_id?: string | null
        }
        Update: {
          asunto?: string | null
          created_at?: string
          destinatario?: string
          dia?: string
          empleado_id?: string
          error?: string | null
          estado?: string
          id?: string
          recibos?: Json
          tipo?: string
          token_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recibo_mails_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      recibo_cargas: {
        Row: {
          base: string | null
          carpeta: string | null
          created_at: string
          detalle: Json
          errores: number
          esperados: number | null
          fin_at: string | null
          id: string
          inicio_at: string
          origen: string
          pdf_encontrados: number
          recibos_nuevos: number
          ya_estaban: number
        }
        Insert: {
          base?: string | null
          carpeta?: string | null
          created_at?: string
          detalle?: Json
          errores?: number
          esperados?: number | null
          fin_at?: string | null
          id?: string
          inicio_at?: string
          origen?: string
          pdf_encontrados?: number
          recibos_nuevos?: number
          ya_estaban?: number
        }
        Update: {
          base?: string | null
          carpeta?: string | null
          created_at?: string
          detalle?: Json
          errores?: number
          esperados?: number | null
          fin_at?: string | null
          id?: string
          inicio_at?: string
          origen?: string
          pdf_encontrados?: number
          recibos_nuevos?: number
          ya_estaban?: number
        }
        Relationships: []
      }
      recibos_sueldo: {
        Row: {
          created_at: string
          empleado_id: string
          estado: string
          firma_agente: string | null
          firma_alto: number | null
          firma_ancho: number | null
          firma_ip: string | null
          firma_pagina: number | null
          firma_x: number | null
          firma_y: number | null
          firmado_at: string | null
          firmado_path: string | null
          id: string
          mime_type: string | null
          nombre_archivo: string
          notas: string | null
          origen: string
          origen_archivo: string | null
          origen_at: string | null
          origen_hash: string | null
          path: string
          periodo: string
          recibo_numero: string | null
          secuencia: number
          size_bytes: number | null
          tipo: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          empleado_id: string
          estado?: string
          firma_agente?: string | null
          firma_alto?: number | null
          firma_ancho?: number | null
          firma_ip?: string | null
          firma_pagina?: number | null
          firma_x?: number | null
          firma_y?: number | null
          firmado_at?: string | null
          firmado_path?: string | null
          id?: string
          mime_type?: string | null
          nombre_archivo: string
          notas?: string | null
          origen?: string
          origen_archivo?: string | null
          origen_at?: string | null
          origen_hash?: string | null
          path: string
          periodo: string
          recibo_numero?: string | null
          secuencia?: number
          size_bytes?: number | null
          tipo?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          empleado_id?: string
          estado?: string
          firma_agente?: string | null
          firma_alto?: number | null
          firma_ancho?: number | null
          firma_ip?: string | null
          firma_pagina?: number | null
          firma_x?: number | null
          firma_y?: number | null
          firmado_at?: string | null
          firmado_path?: string | null
          id?: string
          mime_type?: string | null
          nombre_archivo?: string
          notas?: string | null
          origen?: string
          origen_archivo?: string | null
          origen_at?: string | null
          origen_hash?: string | null
          path?: string
          periodo?: string
          recibo_numero?: string | null
          secuencia?: number
          size_bytes?: number | null
          tipo?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recibos_sueldo_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          activo: boolean | null
          categoria: string | null
          created_at: string
          empresa_id: string
          id: string
          nombre: string
          notas: string | null
          stock_minimo: number
          unidad: string
          updated_at: string
        }
        Insert: {
          activo?: boolean | null
          categoria?: string | null
          created_at?: string
          empresa_id: string
          id?: string
          nombre: string
          notas?: string | null
          stock_minimo?: number
          unidad?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean | null
          categoria?: string | null
          created_at?: string
          empresa_id?: string
          id?: string
          nombre?: string
          notas?: string | null
          stock_minimo?: number
          unidad?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movimientos: {
        Row: {
          cantidad: number
          comprobante: string | null
          created_at: string
          created_by: string | null
          empleado_id: string | null
          empresa_id: string
          fecha: string
          id: string
          item_id: string
          notas: string | null
          precio_unitario: number | null
          proveedor: string | null
          tipo: string
        }
        Insert: {
          cantidad: number
          comprobante?: string | null
          created_at?: string
          created_by?: string | null
          empleado_id?: string | null
          empresa_id: string
          fecha?: string
          id?: string
          item_id: string
          notas?: string | null
          precio_unitario?: number | null
          proveedor?: string | null
          tipo: string
        }
        Update: {
          cantidad?: number
          comprobante?: string | null
          created_at?: string
          created_by?: string | null
          empleado_id?: string | null
          empresa_id?: string
          fecha?: string
          id?: string
          item_id?: string
          notas?: string | null
          precio_unitario?: number | null
          proveedor?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movimientos_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movimientos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movimientos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      tipos_certificado: {
        Row: {
          aplica_empresa: boolean | null
          aplica_equipo: boolean | null
          aplica_personal: boolean | null
          aplica_vehiculo: boolean | null
          descripcion: string | null
          id: string
          nombre: string
          orden: number | null
        }
        Insert: {
          aplica_empresa?: boolean | null
          aplica_equipo?: boolean | null
          aplica_personal?: boolean | null
          aplica_vehiculo?: boolean | null
          descripcion?: string | null
          id?: string
          nombre: string
          orden?: number | null
        }
        Update: {
          aplica_empresa?: boolean | null
          aplica_equipo?: boolean | null
          aplica_personal?: boolean | null
          aplica_vehiculo?: boolean | null
          descripcion?: string | null
          id?: string
          nombre?: string
          orden?: number | null
        }
        Relationships: []
      }
      vehiculos: {
        Row: {
          activo: boolean | null
          anio: number | null
          checklist_activo: boolean
          checklist_cada_dias: number
          checklist_token: string
          conductor_id: string | null
          conductor_nombre: string | null
          created_at: string | null
          descripcion: string | null
          empresa_id: string | null
          id: string
          km_actual: number | null
          km_actualizado_at: string | null
          marca: string | null
          modelo: string | null
          patente: string
          tipo: string | null
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          anio?: number | null
          checklist_activo?: boolean
          checklist_cada_dias?: number
          checklist_token?: string
          conductor_id?: string | null
          conductor_nombre?: string | null
          created_at?: string | null
          descripcion?: string | null
          empresa_id?: string | null
          id?: string
          km_actual?: number | null
          km_actualizado_at?: string | null
          marca?: string | null
          modelo?: string | null
          patente: string
          tipo?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          anio?: number | null
          checklist_activo?: boolean
          checklist_cada_dias?: number
          checklist_token?: string
          conductor_id?: string | null
          conductor_nombre?: string | null
          created_at?: string | null
          descripcion?: string | null
          empresa_id?: string | null
          id?: string
          km_actual?: number | null
          km_actualizado_at?: string | null
          marca?: string | null
          modelo?: string | null
          patente?: string
          tipo?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehiculos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehiculos_conductor_id_fkey"
            columns: ["conductor_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      vehiculo_checklists: {
        Row: {
          created_at: string
          empresa_id: string
          fotos: Json
          id: string
          km: number | null
          km_inconsistente: boolean
          notas_items: Json
          observaciones: string | null
          origen: string
          realizado_por: string | null
          realizado_por_nombre: string
          respuestas: Json
          resultado: string
          vehiculo_id: string
        }
        Insert: {
          created_at?: string
          empresa_id: string
          fotos?: Json
          id?: string
          km?: number | null
          km_inconsistente?: boolean
          notas_items?: Json
          observaciones?: string | null
          origen?: string
          realizado_por?: string | null
          realizado_por_nombre: string
          respuestas?: Json
          resultado: string
          vehiculo_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          fotos?: Json
          id?: string
          km?: number | null
          km_inconsistente?: boolean
          notas_items?: Json
          observaciones?: string | null
          origen?: string
          realizado_por?: string | null
          realizado_por_nombre?: string
          respuestas?: Json
          resultado?: string
          vehiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehiculo_checklists_vehiculo_fkey"
            columns: ["vehiculo_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "vehiculo_checklists_realizado_por_fkey"
            columns: ["realizado_por"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      vehiculo_novedades: {
        Row: {
          checklist_id: string | null
          costo: number | null
          created_at: string
          descripcion: string | null
          empresa_id: string
          estado: string
          fotos: Json
          gravedad: string
          id: string
          item: string | null
          km: number | null
          origen: string
          reportado_por_nombre: string | null
          resolucion: string | null
          resuelta_at: string | null
          resuelta_por: string | null
          titulo: string
          updated_at: string
          vehiculo_id: string
        }
        Insert: {
          checklist_id?: string | null
          costo?: number | null
          created_at?: string
          descripcion?: string | null
          empresa_id: string
          estado?: string
          fotos?: Json
          gravedad?: string
          id?: string
          item?: string | null
          km?: number | null
          origen?: string
          reportado_por_nombre?: string | null
          resolucion?: string | null
          resuelta_at?: string | null
          resuelta_por?: string | null
          titulo: string
          updated_at?: string
          vehiculo_id: string
        }
        Update: {
          checklist_id?: string | null
          costo?: number | null
          created_at?: string
          descripcion?: string | null
          empresa_id?: string
          estado?: string
          fotos?: Json
          gravedad?: string
          id?: string
          item?: string | null
          km?: number | null
          origen?: string
          reportado_por_nombre?: string | null
          resolucion?: string | null
          resuelta_at?: string | null
          resuelta_por?: string | null
          titulo?: string
          updated_at?: string
          vehiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehiculo_novedades_vehiculo_fkey"
            columns: ["vehiculo_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "vehiculo_novedades_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "vehiculo_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      vehiculo_mantenimiento_plan: {
        Row: {
          cada_km: number | null
          cada_meses: number | null
          created_at: string
          empresa_id: string
          id: string
          tipo: string
          vehiculo_id: string
        }
        Insert: {
          cada_km?: number | null
          cada_meses?: number | null
          created_at?: string
          empresa_id: string
          id?: string
          tipo: string
          vehiculo_id: string
        }
        Update: {
          cada_km?: number | null
          cada_meses?: number | null
          created_at?: string
          empresa_id?: string
          id?: string
          tipo?: string
          vehiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vmp_vehiculo_fkey"
            columns: ["vehiculo_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      vehiculo_services: {
        Row: {
          costo: number | null
          created_at: string
          created_by: string | null
          empresa_id: string
          fecha: string
          id: string
          km: number | null
          notas: string | null
          taller: string | null
          tipo: string
          vehiculo_id: string
        }
        Insert: {
          costo?: number | null
          created_at?: string
          created_by?: string | null
          empresa_id: string
          fecha: string
          id?: string
          km?: number | null
          notas?: string | null
          taller?: string | null
          tipo: string
          vehiculo_id: string
        }
        Update: {
          costo?: number | null
          created_at?: string
          created_by?: string | null
          empresa_id?: string
          fecha?: string
          id?: string
          km?: number | null
          notas?: string | null
          taller?: string | null
          tipo?: string
          vehiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehiculo_services_vehiculo_fkey"
            columns: ["vehiculo_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      integraciones: {
        Row: {
          clave: string
          created_at: string
          notas: string | null
          token_hash: string
          updated_at: string
        }
        Insert: {
          clave: string
          created_at?: string
          notas?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          clave?: string
          created_at?: string
          notas?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      flota_encargados: {
        Row: {
          activo: boolean
          created_at: string
          empresa_id: string
          id: string
          nombre: string
          telefono: string
        }
        Insert: {
          activo?: boolean
          created_at?: string
          empresa_id: string
          id?: string
          nombre: string
          telefono: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          empresa_id?: string
          id?: string
          nombre?: string
          telefono?: string
        }
        Relationships: [
          {
            foreignKeyName: "flota_encargados_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      flota_avisos: {
        Row: {
          clave: string
          created_at: string
          destinatarios: number
          empresa_id: string
          error: string | null
          estado: string
          id: string
          mensaje: string
          tipo: string
          vehiculo_id: string | null
        }
        Insert: {
          clave: string
          created_at?: string
          destinatarios?: number
          empresa_id: string
          error?: string | null
          estado?: string
          id?: string
          mensaje: string
          tipo: string
          vehiculo_id?: string | null
        }
        Update: {
          clave?: string
          created_at?: string
          destinatarios?: number
          empresa_id?: string
          error?: string | null
          estado?: string
          id?: string
          mensaje?: string
          tipo?: string
          vehiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flota_avisos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flota_avisos_vehiculo_id_fkey"
            columns: ["vehiculo_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      app_empresa_acceso: { Args: never; Returns: string }
      app_es_rrhh: { Args: never; Returns: boolean }
      app_es_super_admin: { Args: never; Returns: boolean }
      app_rol: { Args: never; Returns: string }
      app_ve_empresa: { Args: { eid: string }; Returns: boolean }
      app_ve_todas_empresas: { Args: never; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
