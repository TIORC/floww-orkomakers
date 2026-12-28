export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      academy_aulas: {
        Row: {
          curso_id: string
          descricao: string
          drive_id: string | null
          duracao_min: number
          fonte: string
          id: string
          ordem: number
          titulo: string
          youtube_id: string | null
        }
        ComputedFields: never
        Insert: {
          curso_id: string
          descricao?: string
          drive_id?: string | null
          duracao_min?: number
          fonte?: string
          id?: string
          ordem?: number
          titulo: string
          youtube_id?: string | null
        }
        Update: {
          curso_id?: string
          descricao?: string
          drive_id?: string | null
          duracao_min?: number
          fonte?: string
          id?: string
          ordem?: number
          titulo?: string
          youtube_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_aulas_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "academy_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_certificados: {
        Row: {
          carga_horaria_min: number
          codigo: string
          colaborador_email: string
          curso_id: string
          curso_titulo: string
          emitido_em: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          carga_horaria_min?: number
          codigo?: string
          colaborador_email: string
          curso_id: string
          curso_titulo: string
          emitido_em?: string
          id?: string
          nome: string
        }
        Update: {
          carga_horaria_min?: number
          codigo?: string
          colaborador_email?: string
          curso_id?: string
          curso_titulo?: string
          emitido_em?: string
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_certificados_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "academy_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_comentarios: {
        Row: {
          aula_id: string
          autor_email: string
          criado_em: string
          id: string
          mensagem: string
        }
        ComputedFields: never
        Insert: {
          aula_id: string
          autor_email: string
          criado_em?: string
          id?: string
          mensagem: string
        }
        Update: {
          aula_id?: string
          autor_email?: string
          criado_em?: string
          id?: string
          mensagem?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_comentarios_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "academy_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_cursos: {
        Row: {
          capa_url: string
          carga_horaria_min: number
          categoria: string
          certificado_modelo: Json | null
          criado_em: string
          criado_por: string
          descricao: string
          id: string
          instrutor: string
          nota_minima: number
          publicado: boolean
          titulo: string
        }
        ComputedFields: never
        Insert: {
          capa_url?: string
          carga_horaria_min?: number
          categoria?: string
          certificado_modelo?: Json | null
          criado_em?: string
          criado_por?: string
          descricao?: string
          id?: string
          instrutor?: string
          nota_minima?: number
          publicado?: boolean
          titulo: string
        }
        Update: {
          capa_url?: string
          carga_horaria_min?: number
          categoria?: string
          certificado_modelo?: Json | null
          criado_em?: string
          criado_por?: string
          descricao?: string
          id?: string
          instrutor?: string
          nota_minima?: number
          publicado?: boolean
          titulo?: string
        }
        Relationships: []
      }
      academy_gabaritos: {
        Row: {
          correta: number
          pergunta_id: string
        }
        ComputedFields: never
        Insert: {
          correta: number
          pergunta_id: string
        }
        Update: {
          correta?: number
          pergunta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_gabaritos_pergunta_id_fkey"
            columns: ["pergunta_id"]
            isOneToOne: true
            referencedRelation: "academy_perguntas"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_perguntas: {
        Row: {
          curso_id: string
          enunciado: string
          id: string
          opcoes: NonNullable<Json>
          ordem: number
        }
        ComputedFields: never
        Insert: {
          curso_id: string
          enunciado: string
          id?: string
          opcoes: NonNullable<Json>
          ordem?: number
        }
        Update: {
          curso_id?: string
          enunciado?: string
          id?: string
          opcoes?: NonNullable<Json>
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "academy_perguntas_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "academy_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_progresso: {
        Row: {
          aula_id: string
          colaborador_email: string
          concluida_em: string
        }
        ComputedFields: never
        Insert: {
          aula_id: string
          colaborador_email: string
          concluida_em?: string
        }
        Update: {
          aula_id?: string
          colaborador_email?: string
          concluida_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_progresso_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "academy_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_tentativas: {
        Row: {
          acertos: number
          aprovado: boolean
          colaborador_email: string
          criado_em: string
          curso_id: string
          id: string
          total: number
        }
        ComputedFields: never
        Insert: {
          acertos: number
          aprovado: boolean
          colaborador_email: string
          criado_em?: string
          curso_id: string
          id?: string
          total: number
        }
        Update: {
          acertos?: number
          aprovado?: boolean
          colaborador_email?: string
          criado_em?: string
          curso_id?: string
          id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "academy_tentativas_curso_id_fkey"
            columns: ["curso_id"]
            isOneToOne: false
            referencedRelation: "academy_cursos"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_eventos: {
        Row: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          convidados?: NonNullable<Json>
          created_at?: string
          criado_por: string
          data_evento: string
          descricao?: string
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          realizada?: boolean
          titulo: string
          updated_at?: string
        }
        Update: {
          convidados?: NonNullable<Json>
          created_at?: string
          criado_por?: string
          data_evento?: string
          descricao?: string
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          realizada?: boolean
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      atividade_log: {
        Row: {
          acao: string
          criado_em: string
          id: number
          quantidade: number
          tabela: string
          usuario_email: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          criado_em?: string
          id?: never
          quantidade?: number
          tabela?: string
          usuario_email?: string
        }
        Update: {
          acao?: string
          criado_em?: string
          id?: never
          quantidade?: number
          tabela?: string
          usuario_email?: string
        }
        Relationships: []
      }
      avisos: {
        Row: {
          criado_em: string
          decidido_em: string | null
          decidido_por_email: string | null
          decidido_por_nome: string
          gestor_email: string | null
          id: string
          motivo_recusa: string
          payload: NonNullable<Json>
          setor: string
          solicitante_email: string
          solicitante_nome: string
          status: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          decidido_em?: string | null
          decidido_por_email?: string | null
          decidido_por_nome?: string
          gestor_email?: string | null
          id?: string
          motivo_recusa?: string
          payload?: NonNullable<Json>
          setor?: string
          solicitante_email: string
          solicitante_nome?: string
          status?: string
          tipo: string
        }
        Update: {
          criado_em?: string
          decidido_em?: string | null
          decidido_por_email?: string | null
          decidido_por_nome?: string
          gestor_email?: string | null
          id?: string
          motivo_recusa?: string
          payload?: NonNullable<Json>
          setor?: string
          solicitante_email?: string
          solicitante_nome?: string
          status?: string
          tipo?: string
        }
        Relationships: []
      }
      avisos_desconsiderados: {
        Row: {
          aviso_id: string
          colaborador_email: string
          criado_em: string
        }
        ComputedFields: never
        Insert: {
          aviso_id: string
          colaborador_email: string
          criado_em?: string
        }
        Update: {
          aviso_id?: string
          colaborador_email?: string
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "avisos_desconsiderados_aviso_id_fkey"
            columns: ["aviso_id"]
            isOneToOne: false
            referencedRelation: "avisos"
            referencedColumns: ["id"]
          },
        ]
      }
      banco_horas_dias: {
        Row: {
          atualizado_em: string
          data: string
          dia_semana: string
          espelho_id: string
          horas_compensar_min: number
          horas_extras_min: number
          horas_faltas_min: number
          id: string
          observacao: string
          trabalhado_min: number
          tratamento: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          data: string
          dia_semana?: string
          espelho_id: string
          horas_compensar_min?: number
          horas_extras_min?: number
          horas_faltas_min?: number
          id?: string
          observacao?: string
          trabalhado_min?: number
          tratamento?: string
        }
        Update: {
          atualizado_em?: string
          data?: string
          dia_semana?: string
          espelho_id?: string
          horas_compensar_min?: number
          horas_extras_min?: number
          horas_faltas_min?: number
          id?: string
          observacao?: string
          trabalhado_min?: number
          tratamento?: string
        }
        Relationships: [
          {
            foreignKeyName: "banco_horas_dias_espelho_id_fkey"
            columns: ["espelho_id"]
            isOneToOne: false
            referencedRelation: "banco_horas_espelhos"
            referencedColumns: ["id"]
          },
        ]
      }
      banco_horas_espelhos: {
        Row: {
          atualizado_em: string
          colaborador_cargo: string
          colaborador_departamento: string
          colaborador_nome: string
          criado_em: string
          horas_compensar_min: number
          horas_extras_min: number
          horas_faltas_min: number
          horas_pagar_desc_min: number
          horas_trabalhadas_min: number
          id: string
          importado_por: string
          mes_referencia: string | null
          observacao: string
          periodo_fim: string
          periodo_inicio: string
          saldo_anterior_min: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          colaborador_cargo?: string
          colaborador_departamento?: string
          colaborador_nome: string
          criado_em?: string
          horas_compensar_min?: number
          horas_extras_min?: number
          horas_faltas_min?: number
          horas_pagar_desc_min?: number
          horas_trabalhadas_min?: number
          id?: string
          importado_por?: string
          mes_referencia?: never
          observacao?: string
          periodo_fim: string
          periodo_inicio: string
          saldo_anterior_min?: number | null
        }
        Update: {
          atualizado_em?: string
          colaborador_cargo?: string
          colaborador_departamento?: string
          colaborador_nome?: string
          criado_em?: string
          horas_compensar_min?: number
          horas_extras_min?: number
          horas_faltas_min?: number
          horas_pagar_desc_min?: number
          horas_trabalhadas_min?: number
          id?: string
          importado_por?: string
          mes_referencia?: never
          observacao?: string
          periodo_fim?: string
          periodo_inicio?: string
          saldo_anterior_min?: number | null
        }
        Relationships: []
      }
      candidaturas: {
        Row: {
          acompanhamento: NonNullable<Json>
          autoriza_armazenamento: boolean
          bairro: string | null
          cep: string | null
          cidade: string | null
          consentimento_em: string
          consentimento_lgpd: boolean
          consentimento_versao: string
          criado_em: string
          curriculo_caminho: string | null
          data_nascimento: string | null
          descricao_experiencia: string | null
          disc_codigo: string | null
          disc_concluido_em: string | null
          email: string | null
          endereco: string | null
          etapa: string
          experiencia_na_area: boolean | null
          foto_caminho: string | null
          hard_skills: string | null
          id: string
          motivacao: string | null
          nome: string
          perfil_disc: string | null
          soft_skills: string | null
          telefone: string
          tempo_experiencia: string | null
          vaga_id: string
        }
        ComputedFields: never
        Insert: {
          acompanhamento?: NonNullable<Json>
          autoriza_armazenamento?: boolean
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          consentimento_em?: string
          consentimento_lgpd: boolean
          consentimento_versao?: string
          criado_em?: string
          curriculo_caminho?: string | null
          data_nascimento?: string | null
          descricao_experiencia?: string | null
          disc_codigo?: string | null
          disc_concluido_em?: string | null
          email?: string | null
          endereco?: string | null
          etapa?: string
          experiencia_na_area?: boolean | null
          foto_caminho?: string | null
          hard_skills?: string | null
          id?: string
          motivacao?: string | null
          nome: string
          perfil_disc?: string | null
          soft_skills?: string | null
          telefone?: string
          tempo_experiencia?: string | null
          vaga_id: string
        }
        Update: {
          acompanhamento?: NonNullable<Json>
          autoriza_armazenamento?: boolean
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          consentimento_em?: string
          consentimento_lgpd?: boolean
          consentimento_versao?: string
          criado_em?: string
          curriculo_caminho?: string | null
          data_nascimento?: string | null
          descricao_experiencia?: string | null
          disc_codigo?: string | null
          disc_concluido_em?: string | null
          email?: string | null
          endereco?: string | null
          etapa?: string
          experiencia_na_area?: boolean | null
          foto_caminho?: string | null
          hard_skills?: string | null
          id?: string
          motivacao?: string | null
          nome?: string
          perfil_disc?: string | null
          soft_skills?: string | null
          telefone?: string
          tempo_experiencia?: string | null
          vaga_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidaturas_vaga_id_fkey"
            columns: ["vaga_id"]
            isOneToOne: false
            referencedRelation: "vagas"
            referencedColumns: ["id"]
          },
        ]
      }
      cargo_senioridades: {
        Row: {
          cargo_id: string
          criado_em: string
          faixa_maxima: number
          faixa_minima: number
          id: string
          nivel: string
          ordem: number
          salario_base: number
        }
        ComputedFields: never
        Insert: {
          cargo_id: string
          criado_em?: string
          faixa_maxima: number
          faixa_minima: number
          id?: string
          nivel: string
          ordem?: number
          salario_base: number
        }
        Update: {
          cargo_id?: string
          criado_em?: string
          faixa_maxima?: number
          faixa_minima?: number
          id?: string
          nivel?: string
          ordem?: number
          salario_base?: number
        }
        Relationships: [
          {
            foreignKeyName: "cargo_senioridades_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
        ]
      }
      cargos: {
        Row: {
          atualizado_em: string
          cbo: string
          criado_em: string
          descritivo: string
          descritivo_detalhes: NonNullable<Json>
          id: string
          nome: string
          setor: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cbo?: string
          criado_em?: string
          descritivo?: string
          descritivo_detalhes?: NonNullable<Json>
          id?: string
          nome: string
          setor: string
        }
        Update: {
          atualizado_em?: string
          cbo?: string
          criado_em?: string
          descritivo?: string
          descritivo_detalhes?: NonNullable<Json>
          id?: string
          nome?: string
          setor?: string
        }
        Relationships: []
      }
      checkin_sentimento: {
        Row: {
          atualizado_em: string
          colaborador_email: string
          criado_em: string
          data: string
          emocao: string
          id: string
          motivo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          colaborador_email: string
          criado_em?: string
          data?: string
          emocao: string
          id?: string
          motivo?: string
        }
        Update: {
          atualizado_em?: string
          colaborador_email?: string
          criado_em?: string
          data?: string
          emocao?: string
          id?: string
          motivo?: string
        }
        Relationships: []
      }
      clientes: {
        Row: {
          area_responsavel: Database["public"]["Enums"]["area_tipo"]
          ativo: boolean
          created_at: string
          gestor_carteira_id: string | null
          id: string
          nome: string
          nps_medio: number | null
          plano: Database["public"]["Enums"]["plano_tipo"]
          ultimo_contato: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_responsavel: Database["public"]["Enums"]["area_tipo"]
          ativo?: boolean
          created_at?: string
          gestor_carteira_id?: string | null
          id?: string
          nome: string
          nps_medio?: number | null
          plano?: Database["public"]["Enums"]["plano_tipo"]
          ultimo_contato?: string | null
          updated_at?: string
        }
        Update: {
          area_responsavel?: Database["public"]["Enums"]["area_tipo"]
          ativo?: boolean
          created_at?: string
          gestor_carteira_id?: string | null
          id?: string
          nome?: string
          nps_medio?: number | null
          plano?: Database["public"]["Enums"]["plano_tipo"]
          ultimo_contato?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_gestor_carteira_id_fkey"
            columns: ["gestor_carteira_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      colaborador_historico_cargos: {
        Row: {
          cargo: string
          cargo_visivel: string
          colaborador_email: string
          departamento: string
          foto_url: string
          id: string
          inicio: string
          nivel_acesso: string
          origem: string
          registrado_em: string
        }
        ComputedFields: never
        Insert: {
          cargo?: string
          cargo_visivel?: string
          colaborador_email: string
          departamento?: string
          foto_url?: string
          id?: string
          inicio: string
          nivel_acesso?: string
          origem?: string
          registrado_em?: string
        }
        Update: {
          cargo?: string
          cargo_visivel?: string
          colaborador_email?: string
          departamento?: string
          foto_url?: string
          id?: string
          inicio?: string
          nivel_acesso?: string
          origem?: string
          registrado_em?: string
        }
        Relationships: []
      }
      colaboradores: {
        Row: {
          area: Database["public"]["Enums"]["area_tipo"]
          ativo: boolean
          created_at: string
          custo_total: number | null
          encargos_percentual: number
          funcao: string
          id: string
          meta_produtividade_mensal: number
          nome: string
          salario: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area: Database["public"]["Enums"]["area_tipo"]
          ativo?: boolean
          created_at?: string
          custo_total?: never
          encargos_percentual?: number
          funcao: string
          id?: string
          meta_produtividade_mensal?: number
          nome: string
          salario?: number
          updated_at?: string
        }
        Update: {
          area?: Database["public"]["Enums"]["area_tipo"]
          ativo?: boolean
          created_at?: string
          custo_total?: never
          encargos_percentual?: number
          funcao?: string
          id?: string
          meta_produtividade_mensal?: number
          nome?: string
          salario?: number
          updated_at?: string
        }
        Relationships: []
      }
      colaboradores_importados: {
        Row: {
          acesso_master: boolean
          atualizado_em: string
          biografia: string
          cargo: string
          cargo_visivel: string
          conta_criada_por_contratacao: boolean
          cpf: string
          criado_em: string
          data_admissao: string
          data_cadastro: string
          data_nascimento: string
          departamento: string
          desativacao_ate: string | null
          desligamento: string
          email: string
          etnia: string
          foto_url: string | null
          genero: string
          gestor_direto: string
          gestor_direto_email: string
          grupos: string
          id: string
          id_planilha: string
          idioma: string
          matricula: string
          motivo_desligamento: string
          motivo_desligamento_outros: string
          nivel_acesso: string
          nome: string
          nome_completo: string
          observacao_desligamento: string
          origem_cadastro: string
          origem_candidatura_id: string | null
          ouvidor: boolean
          papel: string
          participa_gamificacao: string
          perfil_disc: string | null
          sexo: string
          situacao: string
          sublider_area: string
          tipo_desligamento: string
          ultimo_acesso: string
          ultimo_dia_trabalhado: string
          unidade: string
        }
        ComputedFields: never
        Insert: {
          acesso_master?: boolean
          atualizado_em?: string
          biografia?: string
          cargo?: string
          cargo_visivel?: string
          conta_criada_por_contratacao?: boolean
          cpf?: string
          criado_em?: string
          data_admissao?: string
          data_cadastro?: string
          data_nascimento?: string
          departamento?: string
          desativacao_ate?: string | null
          desligamento?: string
          email: string
          etnia?: string
          foto_url?: string | null
          genero?: string
          gestor_direto?: string
          gestor_direto_email?: string
          grupos?: string
          id?: string
          id_planilha: string
          idioma?: string
          matricula?: string
          motivo_desligamento?: string
          motivo_desligamento_outros?: string
          nivel_acesso?: string
          nome: string
          nome_completo: string
          observacao_desligamento?: string
          origem_cadastro?: string
          origem_candidatura_id?: string | null
          ouvidor?: boolean
          papel?: string
          participa_gamificacao?: string
          perfil_disc?: string | null
          sexo?: string
          situacao?: string
          sublider_area?: string
          tipo_desligamento?: string
          ultimo_acesso?: string
          ultimo_dia_trabalhado?: string
          unidade?: string
        }
        Update: {
          acesso_master?: boolean
          atualizado_em?: string
          biografia?: string
          cargo?: string
          cargo_visivel?: string
          conta_criada_por_contratacao?: boolean
          cpf?: string
          criado_em?: string
          data_admissao?: string
          data_cadastro?: string
          data_nascimento?: string
          departamento?: string
          desativacao_ate?: string | null
          desligamento?: string
          email?: string
          etnia?: string
          foto_url?: string | null
          genero?: string
          gestor_direto?: string
          gestor_direto_email?: string
          grupos?: string
          id?: string
          id_planilha?: string
          idioma?: string
          matricula?: string
          motivo_desligamento?: string
          motivo_desligamento_outros?: string
          nivel_acesso?: string
          nome?: string
          nome_completo?: string
          observacao_desligamento?: string
          origem_cadastro?: string
          origem_candidatura_id?: string | null
          ouvidor?: boolean
          papel?: string
          participa_gamificacao?: string
          perfil_disc?: string | null
          sexo?: string
          situacao?: string
          sublider_area?: string
          tipo_desligamento?: string
          ultimo_acesso?: string
          ultimo_dia_trabalhado?: string
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "colaboradores_importados_origem_candidatura_id_fkey"
            columns: ["origem_candidatura_id"]
            isOneToOne: false
            referencedRelation: "candidaturas"
            referencedColumns: ["id"]
          },
        ]
      }
      comunicado_confirmacoes: {
        Row: {
          comunicado_id: string
          de_acordo_em: string
          email: string
          li_em: string
        }
        ComputedFields: never
        Insert: {
          comunicado_id: string
          de_acordo_em?: string
          email: string
          li_em?: string
        }
        Update: {
          comunicado_id?: string
          de_acordo_em?: string
          email?: string
          li_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "comunicado_confirmacoes_comunicado_id_fkey"
            columns: ["comunicado_id"]
            isOneToOne: false
            referencedRelation: "comunicados"
            referencedColumns: ["id"]
          },
        ]
      }
      comunicado_destinatarios: {
        Row: {
          comunicado_id: string
          email: string
        }
        ComputedFields: never
        Insert: {
          comunicado_id: string
          email: string
        }
        Update: {
          comunicado_id?: string
          email?: string
        }
        Relationships: [
          {
            foreignKeyName: "comunicado_destinatarios_comunicado_id_fkey"
            columns: ["comunicado_id"]
            isOneToOne: false
            referencedRelation: "comunicados"
            referencedColumns: ["id"]
          },
        ]
      }
      comunicados: {
        Row: {
          autor_email: string | null
          autor_id: string
          destaque: boolean
          id: string
          mensagem: string
          mensagem_html: string | null
          publicado_em: string
          publico_tipo: string
          publico_valores: string[]
          titulo: string
        }
        ComputedFields: never
        Insert: {
          autor_email?: string | null
          autor_id?: string
          destaque?: boolean
          id?: string
          mensagem: string
          mensagem_html?: string | null
          publicado_em?: string
          publico_tipo?: string
          publico_valores?: string[]
          titulo: string
        }
        Update: {
          autor_email?: string | null
          autor_id?: string
          destaque?: boolean
          id?: string
          mensagem?: string
          mensagem_html?: string | null
          publicado_em?: string
          publico_tipo?: string
          publico_valores?: string[]
          titulo?: string
        }
        Relationships: []
      }
      disc_resultados_colaboradores: {
        Row: {
          codigo: string
          concluido_em: string
          email: string
          perfil_principal: string | null
          perfil_secundario: string | null
        }
        ComputedFields: never
        Insert: {
          codigo: string
          concluido_em?: string
          email: string
          perfil_principal?: string | null
          perfil_secundario?: string | null
        }
        Update: {
          codigo?: string
          concluido_em?: string
          email?: string
          perfil_principal?: string | null
          perfil_secundario?: string | null
        }
        Relationships: []
      }
      email_envios: {
        Row: {
          assunto: string | null
          criado_em: string
          destinatario: string | null
          detalhe: string | null
          evento: string
          id: string
          referencia: string
          status: string
        }
        ComputedFields: never
        Insert: {
          assunto?: string | null
          criado_em?: string
          destinatario?: string | null
          detalhe?: string | null
          evento: string
          id?: string
          referencia: string
          status: string
        }
        Update: {
          assunto?: string | null
          criado_em?: string
          destinatario?: string | null
          detalhe?: string | null
          evento?: string
          id?: string
          referencia?: string
          status?: string
        }
        Relationships: []
      }
      feedback_reacoes: {
        Row: {
          autor_id: string
          criado_em: string
          emoji: string
          feedback_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string
          criado_em?: string
          emoji: string
          feedback_id: string
          id?: string
        }
        Update: {
          autor_id?: string
          criado_em?: string
          emoji?: string
          feedback_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_reacoes_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedbacks"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_respostas: {
        Row: {
          autor_email: string
          autor_id: string
          criado_em: string
          feedback_id: string
          id: string
          mensagem: string
        }
        ComputedFields: never
        Insert: {
          autor_email: string
          autor_id?: string
          criado_em?: string
          feedback_id: string
          id?: string
          mensagem: string
        }
        Update: {
          autor_email?: string
          autor_id?: string
          criado_em?: string
          feedback_id?: string
          id?: string
          mensagem?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_respostas_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedbacks"
            referencedColumns: ["id"]
          },
        ]
      }
      feedbacks: {
        Row: {
          autor_email: string
          autor_id: string
          criado_em: string
          destinatario_email: string
          id: string
          mensagem: string
          nota_confiabilidade_transparencia: number | null
          nota_encantamento_cliente: number | null
          nota_proatividade_autonomia: number | null
          nota_responsabilidade_produtividade: number | null
        }
        ComputedFields: never
        Insert: {
          autor_email: string
          autor_id?: string
          criado_em?: string
          destinatario_email: string
          id?: string
          mensagem: string
          nota_confiabilidade_transparencia?: number | null
          nota_encantamento_cliente?: number | null
          nota_proatividade_autonomia?: number | null
          nota_responsabilidade_produtividade?: number | null
        }
        Update: {
          autor_email?: string
          autor_id?: string
          criado_em?: string
          destinatario_email?: string
          id?: string
          mensagem?: string
          nota_confiabilidade_transparencia?: number | null
          nota_encantamento_cliente?: number | null
          nota_proatividade_autonomia?: number | null
          nota_responsabilidade_produtividade?: number | null
        }
        Relationships: []
      }
      feriados_cadastrados: {
        Row: {
          abrangencia: string
          atualizado_em: string
          criado_em: string
          criado_por_email: string
          data: string
          id: string
          nome: string
          recorrente: boolean
          tipo: string
        }
        ComputedFields: never
        Insert: {
          abrangencia?: string
          atualizado_em?: string
          criado_em?: string
          criado_por_email?: string
          data: string
          id?: string
          nome: string
          recorrente?: boolean
          tipo: string
        }
        Update: {
          abrangencia?: string
          atualizado_em?: string
          criado_em?: string
          criado_por_email?: string
          data?: string
          id?: string
          nome?: string
          recorrente?: boolean
          tipo?: string
        }
        Relationships: []
      }
      ferias_alertas_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string
          dias: number[]
          id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string
          dias?: number[]
          id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string
          dias?: number[]
          id?: string
        }
        Relationships: []
      }
      ferias_direitos: {
        Row: {
          ajustado_em: string
          ajustado_por: string
          ciclo_inicio: string
          colaborador_email: string
          dias_direito: number
          motivo_ajuste: string
        }
        ComputedFields: never
        Insert: {
          ajustado_em?: string
          ajustado_por?: string
          ciclo_inicio: string
          colaborador_email: string
          dias_direito?: number
          motivo_ajuste?: string
        }
        Update: {
          ajustado_em?: string
          ajustado_por?: string
          ciclo_inicio?: string
          colaborador_email?: string
          dias_direito?: number
          motivo_ajuste?: string
        }
        Relationships: []
      }
      ferias_programadas: {
        Row: {
          colaborador_email: string
          colaborador_nome: string
          criado_em: string
          fim: string
          id: string
          inicio: string
          programado_por_email: string
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          colaborador_nome?: string
          criado_em?: string
          fim: string
          id?: string
          inicio: string
          programado_por_email: string
        }
        Update: {
          colaborador_email?: string
          colaborador_nome?: string
          criado_em?: string
          fim?: string
          id?: string
          inicio?: string
          programado_por_email?: string
        }
        Relationships: []
      }
      ferias_usufrutos: {
        Row: {
          cancelado_em: string | null
          cancelado_por: string | null
          ciclo_inicio: string
          colaborador_email: string
          criado_em: string
          criado_por: string
          dias: number | null
          fim: string
          id: string
          inicio: string
          motivo_cancelamento: string
          status: string
          substitui_id: string | null
        }
        ComputedFields: never
        Insert: {
          cancelado_em?: string | null
          cancelado_por?: string | null
          ciclo_inicio: string
          colaborador_email: string
          criado_em?: string
          criado_por?: string
          dias?: never
          fim: string
          id?: string
          inicio: string
          motivo_cancelamento?: string
          status?: string
          substitui_id?: string | null
        }
        Update: {
          cancelado_em?: string | null
          cancelado_por?: string | null
          ciclo_inicio?: string
          colaborador_email?: string
          criado_em?: string
          criado_por?: string
          dias?: never
          fim?: string
          id?: string
          inicio?: string
          motivo_cancelamento?: string
          status?: string
          substitui_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ferias_usufrutos_substitui_id_fkey"
            columns: ["substitui_id"]
            isOneToOne: false
            referencedRelation: "ferias_usufrutos"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_mensal: {
        Row: {
          created_at: string
          custo_folha: number
          despesas_fixas: number
          id: string
          lucro_operacional: number | null
          mes: string
          receita_consultoria: number
          receita_contabil: number
          receita_dp: number
          receita_fiscal: number
          receita_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custo_folha?: number
          despesas_fixas?: number
          id?: string
          lucro_operacional?: never
          mes: string
          receita_consultoria?: number
          receita_contabil?: number
          receita_dp?: number
          receita_fiscal?: number
          receita_total?: number
        }
        Update: {
          created_at?: string
          custo_folha?: number
          despesas_fixas?: number
          id?: string
          lucro_operacional?: never
          mes?: string
          receita_consultoria?: number
          receita_contabil?: number
          receita_dp?: number
          receita_fiscal?: number
          receita_total?: number
        }
        Relationships: []
      }
      historico_ranking_mensal: {
        Row: {
          ano: number
          colaborador_id: string | null
          criado_em: string
          foto_url: string | null
          id: string
          mes: number
          meta: number
          nome: string
          pontos: number
          posicao: number
          setor: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          colaborador_id?: string | null
          criado_em?: string
          foto_url?: string | null
          id?: string
          mes: number
          meta?: number
          nome: string
          pontos?: number
          posicao: number
          setor?: string
        }
        Update: {
          ano?: number
          colaborador_id?: string | null
          criado_em?: string
          foto_url?: string | null
          id?: string
          mes?: number
          meta?: number
          nome?: string
          pontos?: number
          posicao?: number
          setor?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_ranking_mensal_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_importados"
            referencedColumns: ["id"]
          },
        ]
      }
      inscricoes_limite_uso: {
        Row: {
          chave: string
          janela_inicio: string
          total: number
        }
        ComputedFields: never
        Insert: {
          chave: string
          janela_inicio?: string
          total?: number
        }
        Update: {
          chave?: string
          janela_inicio?: string
          total?: number
        }
        Relationships: []
      }
      inventory_mobile_entries: {
        Row: {
          categoria_id: string | null
          created_at: string
          created_by: string
          data: string
          equipamento: string
          es_text: string | null
          id: string
          patrimonio: string | null
          status: string
          ti_name: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          created_at?: string
          created_by?: string
          data?: string
          equipamento: string
          es_text?: string | null
          id?: string
          patrimonio?: string | null
          status?: string
          ti_name: string
          tipo: string
        }
        Update: {
          categoria_id?: string | null
          created_at?: string
          created_by?: string
          data?: string
          equipamento?: string
          es_text?: string | null
          id?: string
          patrimonio?: string | null
          status?: string
          ti_name?: string
          tipo?: string
        }
        Relationships: []
      }
      notificacoes: {
        Row: {
          ator_foto_url: string | null
          ator_nome: string
          criada_em: string
          destinatario_email: string
          id: string
          lida: boolean
          texto: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          ator_foto_url?: string | null
          ator_nome?: string
          criada_em?: string
          destinatario_email: string
          id?: string
          lida?: boolean
          texto: string
          tipo?: string
        }
        Update: {
          ator_foto_url?: string | null
          ator_nome?: string
          criada_em?: string
          destinatario_email?: string
          id?: string
          lida?: boolean
          texto?: string
          tipo?: string
        }
        Relationships: []
      }
      nps_avaliacoes: {
        Row: {
          cliente_id: string
          comentario: string | null
          created_at: string
          data_avaliacao: string
          id: string
          nota: number
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          comentario?: string | null
          created_at?: string
          data_avaliacao?: string
          id?: string
          nota: number
        }
        Update: {
          cliente_id?: string
          comentario?: string | null
          created_at?: string
          data_avaliacao?: string
          id?: string
          nota?: number
        }
        Relationships: [
          {
            foreignKeyName: "nps_avaliacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_tarefas: {
        Row: {
          aprendizados: string
          atualizado_em: string
          colaborador_email: string
          concluida_em: string | null
          progresso: string
          tarefa: string
        }
        ComputedFields: never
        Insert: {
          aprendizados?: string
          atualizado_em?: string
          colaborador_email: string
          concluida_em?: string | null
          progresso?: string
          tarefa: string
        }
        Update: {
          aprendizados?: string
          atualizado_em?: string
          colaborador_email?: string
          concluida_em?: string | null
          progresso?: string
          tarefa?: string
        }
        Relationships: []
      }
      pdi_exclusoes: {
        Row: {
          colaborador_email: string
          excluido_em: string
          gestor_email: string
          id: string
          motivo: string
          plano_categoria: string | null
          plano_tipo: string | null
          plano_titulo: string
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          excluido_em?: string
          gestor_email: string
          id?: string
          motivo: string
          plano_categoria?: string | null
          plano_tipo?: string | null
          plano_titulo?: string
        }
        Update: {
          colaborador_email?: string
          excluido_em?: string
          gestor_email?: string
          id?: string
          motivo?: string
          plano_categoria?: string | null
          plano_tipo?: string | null
          plano_titulo?: string
        }
        Relationships: []
      }
      pdi_objetivos: {
        Row: {
          bloco: string | null
          bloco_descricao: string | null
          concluido: boolean
          concluido_em: string | null
          criado_em: string
          descricao: string
          detalhe: string | null
          id: string
          plano_id: string
          prazo: string | null
          tipo_tarefa: string | null
        }
        ComputedFields: never
        Insert: {
          bloco?: string | null
          bloco_descricao?: string | null
          concluido?: boolean
          concluido_em?: string | null
          criado_em?: string
          descricao: string
          detalhe?: string | null
          id?: string
          plano_id: string
          prazo?: string | null
          tipo_tarefa?: string | null
        }
        Update: {
          bloco?: string | null
          bloco_descricao?: string | null
          concluido?: boolean
          concluido_em?: string | null
          criado_em?: string
          descricao?: string
          detalhe?: string | null
          id?: string
          plano_id?: string
          prazo?: string | null
          tipo_tarefa?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdi_objetivos_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_desenvolvimento"
            referencedColumns: ["id"]
          },
        ]
      }
      planos_carreira: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          id: string
          linhas: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          id: string
          linhas?: NonNullable<Json>
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          id?: string
          linhas?: NonNullable<Json>
        }
        Relationships: []
      }
      planos_desenvolvimento: {
        Row: {
          categoria: string
          colaborador_email: string
          criado_em: string
          data_inicio: string | null
          finalizado_em: string | null
          id: string
          prazo: string | null
          tempo_quantidade: number | null
          tempo_unidade: string | null
          tipo: string | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          categoria?: string
          colaborador_email: string
          criado_em?: string
          data_inicio?: string | null
          finalizado_em?: string | null
          id?: string
          prazo?: string | null
          tempo_quantidade?: number | null
          tempo_unidade?: string | null
          tipo?: string | null
          titulo: string
        }
        Update: {
          categoria?: string
          colaborador_email?: string
          criado_em?: string
          data_inicio?: string | null
          finalizado_em?: string | null
          id?: string
          prazo?: string | null
          tempo_quantidade?: number | null
          tempo_unidade?: string | null
          tipo?: string | null
          titulo?: string
        }
        Relationships: []
      }
      ponto_batidas: {
        Row: {
          colaborador_email: string
          colaborador_nome: string
          criado_em: string
          id: string
          latitude: number
          longitude: number
          precisao: number | null
          registrado_em: string
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          colaborador_nome?: string
          criado_em?: string
          id?: string
          latitude: number
          longitude: number
          precisao?: number | null
          registrado_em?: string
        }
        Update: {
          colaborador_email?: string
          colaborador_nome?: string
          criado_em?: string
          id?: string
          latitude?: number
          longitude?: number
          precisao?: number | null
          registrado_em?: string
        }
        Relationships: []
      }
      ponto_solicitacoes: {
        Row: {
          criado_em: string
          data: string
          entrada: string | null
          id: string
          motivo: string
          saida: string | null
          solicitante_email: string
          solicitante_nome: string
          status: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          data: string
          entrada?: string | null
          id?: string
          motivo?: string
          saida?: string | null
          solicitante_email: string
          solicitante_nome?: string
          status?: string
          tipo: string
        }
        Update: {
          criado_em?: string
          data?: string
          entrada?: string | null
          id?: string
          motivo?: string
          saida?: string | null
          solicitante_email?: string
          solicitante_nome?: string
          status?: string
          tipo?: string
        }
        Relationships: []
      }
      reconhecimento_comentarios: {
        Row: {
          autor_email: string
          autor_nome: string
          criado_em: string
          id: string
          reconhecimento_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          autor_email: string
          autor_nome?: string
          criado_em?: string
          id?: string
          reconhecimento_id: string
          texto: string
        }
        Update: {
          autor_email?: string
          autor_nome?: string
          criado_em?: string
          id?: string
          reconhecimento_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconhecimento_comentarios_reconhecimento_id_fkey"
            columns: ["reconhecimento_id"]
            isOneToOne: false
            referencedRelation: "reconhecimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      reconhecimento_curtidas: {
        Row: {
          colaborador_email: string
          criado_em: string
          reconhecimento_id: string
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          criado_em?: string
          reconhecimento_id: string
        }
        Update: {
          colaborador_email?: string
          criado_em?: string
          reconhecimento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconhecimento_curtidas_reconhecimento_id_fkey"
            columns: ["reconhecimento_id"]
            isOneToOne: false
            referencedRelation: "reconhecimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      reconhecimento_mencoes: {
        Row: {
          foto_url: string | null
          id: string
          reconhecimento_id: string
          rotulo: string
          tipo: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          foto_url?: string | null
          id?: string
          reconhecimento_id: string
          rotulo: string
          tipo: string
          valor: string
        }
        Update: {
          foto_url?: string | null
          id?: string
          reconhecimento_id?: string
          rotulo?: string
          tipo?: string
          valor?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconhecimento_mencoes_reconhecimento_id_fkey"
            columns: ["reconhecimento_id"]
            isOneToOne: false
            referencedRelation: "reconhecimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      reconhecimentos: {
        Row: {
          autor_email: string
          autor_foto: string | null
          autor_nome: string
          cargo_promovido: string | null
          criado_em: string
          id: string
          mensagem: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          autor_email: string
          autor_foto?: string | null
          autor_nome?: string
          cargo_promovido?: string | null
          criado_em?: string
          id?: string
          mensagem: string
          tipo?: string
        }
        Update: {
          autor_email?: string
          autor_foto?: string | null
          autor_nome?: string
          cargo_promovido?: string | null
          criado_em?: string
          id?: string
          mensagem?: string
          tipo?: string
        }
        Relationships: []
      }
      respostas_pesquisa: {
        Row: {
          colaborador_email: string
          id: string
          pesquisa: string
          respondido_em: string
          resposta: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          id?: string
          pesquisa: string
          respondido_em?: string
          resposta?: NonNullable<Json>
        }
        Update: {
          colaborador_email?: string
          id?: string
          pesquisa?: string
          respondido_em?: string
          resposta?: NonNullable<Json>
        }
        Relationships: []
      }
      setor_gestores: {
        Row: {
          criado_em: string
          gestor_email: string
          setor_nome: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          gestor_email: string
          setor_nome: string
        }
        Update: {
          criado_em?: string
          gestor_email?: string
          setor_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "setor_gestores_setor_nome_fkey"
            columns: ["setor_nome"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["nome"]
          },
        ]
      }
      setores: {
        Row: {
          criado_em: string
          id: string
          nome: string
          sigla: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: string
          nome: string
          sigla: string
        }
        Update: {
          criado_em?: string
          id?: string
          nome?: string
          sigla?: string
        }
        Relationships: []
      }
      tarefas: {
        Row: {
          area: Database["public"]["Enums"]["area_tipo"]
          cliente_id: string | null
          colaborador_id: string | null
          complexidade: Database["public"]["Enums"]["complexidade_tipo"]
          created_at: string
          data_inicio: string
          id: string
          prazo: string
          status: Database["public"]["Enums"]["tarefa_status"]
          tempo_gasto_minutos: number | null
          tipo_tarefa: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area: Database["public"]["Enums"]["area_tipo"]
          cliente_id?: string | null
          colaborador_id?: string | null
          complexidade?: Database["public"]["Enums"]["complexidade_tipo"]
          created_at?: string
          data_inicio?: string
          id?: string
          prazo: string
          status?: Database["public"]["Enums"]["tarefa_status"]
          tempo_gasto_minutos?: number | null
          tipo_tarefa: string
          updated_at?: string
        }
        Update: {
          area?: Database["public"]["Enums"]["area_tipo"]
          cliente_id?: string | null
          colaborador_id?: string | null
          complexidade?: Database["public"]["Enums"]["complexidade_tipo"]
          created_at?: string
          data_inicio?: string
          id?: string
          prazo?: string
          status?: Database["public"]["Enums"]["tarefa_status"]
          tempo_gasto_minutos?: number | null
          tipo_tarefa?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tarefas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarefas_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          colaborador_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          role: string
          user_id: string
        }
        Update: {
          colaborador_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores_importados"
            referencedColumns: ["id"]
          },
        ]
      }
      vagas: {
        Row: {
          cargo_id: string
          criado_em: string
          criado_por: string | null
          detalhes: NonNullable<Json>
          id: string
          inscricoes_abertas: boolean
          setor: string
          status: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          cargo_id: string
          criado_em?: string
          criado_por?: string | null
          detalhes?: NonNullable<Json>
          id?: string
          inscricoes_abertas?: boolean
          setor: string
          status?: string
          titulo: string
        }
        Update: {
          cargo_id?: string
          criado_em?: string
          criado_por?: string | null
          detalhes?: NonNullable<Json>
          id?: string
          inscricoes_abertas?: boolean
          setor?: string
          status?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "vagas_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      academy_liberar_curso_para_admitidos: {
        Args: { p_antes: string; p_curso_id: string }
        Returns: number
      }
      acessos_diarios_comparativo: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ativar_registro_de_atividades: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      banco_horas_regiao_do_espelho: {
        Args: { p_nome: string }
        Returns: string
      }
      banco_horas_regiao_do_gestor: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      buscar_codigo_disc_anterior: {
        Args: {
          p_data_nascimento: string
          p_email: string
          p_excluir: string
          p_nome: string
          p_telefone: string
        }
        Returns: string
      }
      caminho_inscricao_valido: {
        Args: { p_bucket: string; p_nome: string }
        Returns: boolean
      }
      codigos_disc_equipe: {
        Args: Record<PropertyKey, never>
        Returns: {
          codigo: string
          email: string
        }[]
      }
      consumir_limite_inscricao: {
        Args: { p_chave: string; p_janela: string; p_max: number }
        Returns: boolean
      }
      criar_agenda_evento: {
        Args: {
          convidados?: Json
          data_evento: string
          descricao?: string
          email_caller: string
          hora_fim?: string
          hora_inicio?: string
          titulo: string
        }
        Returns: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agenda_eventos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      criar_pdi_para_liderado:
        | {
            Args: {
              p_categoria?: string
              p_colaborador_email: string
              p_objetivos: Json
              p_prazo: string
              p_tipo: string
              p_titulo: string
            }
            Returns: string
          }
        | {
            Args: {
              p_categoria?: string
              p_colaborador_email: string
              p_data_inicio?: string
              p_objetivos: Json
              p_prazo: string
              p_tempo_quantidade?: number
              p_tempo_unidade?: string
              p_tipo: string
              p_titulo: string
            }
            Returns: string
          }
      data_br_para_data: { Args: { p: string }; Returns: string }
      eh_gestao_ou_administracao: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      eh_rh_ou_administracao: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      emitir_certificado_academy: {
        Args: { p_curso_id: string }
        Returns: {
          carga_horaria_min: number
          codigo: string
          colaborador_email: string
          curso_id: string
          curso_titulo: string
          emitido_em: string
          id: string
          nome: string
        }
        SetofOptions: {
          from: "*"
          to: "academy_certificados"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      excluir_agenda_evento: {
        Args: { email_caller: string; evento_id: string }
        Returns: undefined
      }
      excluir_pdi_liderado: {
        Args: { p_motivo: string; p_plano_id: string }
        Returns: undefined
      }
      feedback_destinatario: {
        Args: { p_feedback_id: string }
        Returns: boolean
      }
      feedback_participante: {
        Args: { p_feedback_id: string }
        Returns: boolean
      }
      get_banco_horas_dias_do_setor: {
        Args: { p_espelho_id: string }
        Returns: {
          atualizado_em: string
          data: string
          dia_semana: string
          espelho_id: string
          horas_compensar_min: number
          horas_extras_min: number
          horas_faltas_min: number
          id: string
          observacao: string
          trabalhado_min: number
          tratamento: string
        }[]
        SetofOptions: {
          from: "*"
          to: "banco_horas_dias"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_banco_horas_do_setor: {
        Args: Record<PropertyKey, never>
        Returns: {
          colaborador_cargo: string
          colaborador_departamento: string
          colaborador_nome: string
          horas_compensar_min: number
          horas_extras_min: number
          horas_faltas_min: number
          horas_pagar_desc_min: number
          horas_trabalhadas_min: number
          id: string
          mes_referencia: string
          observacao: string
          periodo_fim: string
          periodo_inicio: string
          saldo_anterior_min: number
        }[]
      }
      inscricao_vaga_publica: { Args: { p_vaga: string }; Returns: Json }
      listar_agenda_eventos: {
        Args: { email_caller: string }
        Returns: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agenda_eventos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      listar_logs_sistema: {
        Args: { p_limite?: number }
        Returns: {
          data_evento: string
          descricao: string
          origem: string
          quem: string
        }[]
      }
      marcar_agenda_evento_realizada: {
        Args: { email_caller: string; evento_id: string; marcar: boolean }
        Returns: undefined
      }
      meu_resultado_disc: { Args: Record<PropertyKey, never>; Returns: string }
      nomes_da_tabela_para_log: {
        Args: { p_tabela: string }
        Returns: string[]
      }
      normalizar_nome_banco: { Args: { nome: string }; Returns: string }
      pdi_planos_liderado: {
        Args: { p_colaborador_email: string }
        Returns: Json
      }
      pdi_situacao_equipe: {
        Args: Record<PropertyKey, never>
        Returns: {
          categoria: string
          colaborador_email: string
          departamento: string
          quantidade: number
          situacao: string
        }[]
      }
      pode_administrar_setores: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pode_gerir_academy: { Args: Record<PropertyKey, never>; Returns: boolean }
      pode_gerir_banco_de_horas: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pode_gerir_liderado: {
        Args: { p_colaborador_email: string }
        Returns: boolean
      }
      pode_ver_ferias_de: { Args: { p_email: string }; Returns: boolean }
      pode_ver_logs_sistema: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pode_zerar_banco_de_horas: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      regiao_banco_horas: { Args: { unidade: string }; Returns: string }
      registrar_atividade_conta: {
        Args: { p_acao: string }
        Returns: undefined
      }
      registrar_inscricao: {
        Args: {
          p_autoriza_armazenamento?: boolean
          p_bairro?: string
          p_cep?: string
          p_cidade?: string
          p_consentimento: boolean
          p_consentimento_versao?: string
          p_curriculo_caminho: string
          p_data_nascimento: string
          p_descricao_experiencia?: string
          p_email?: string
          p_endereco?: string
          p_experiencia_na_area?: boolean
          p_foto_caminho: string
          p_hard_skills?: string
          p_id: string
          p_motivacao?: string
          p_nome: string
          p_perfil_disc?: string
          p_soft_skills?: string
          p_telefone?: string
          p_tempo_experiencia?: string
          p_vaga: string
        }
        Returns: string
      }
      registrar_meu_resultado_disc: {
        Args: {
          p_codigo: string
          p_perfil_principal: string
          p_perfil_secundario: string
        }
        Returns: boolean
      }
      registrar_resultado_disc: {
        Args: { p_codigo: string; p_id: string }
        Returns: boolean
      }
      responder_quiz_academy: {
        Args: { p_curso_id: string; p_respostas: Json }
        Returns: Json
      }
      seguranca_administracao: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      seguranca_le_registro_pessoal: {
        Args: { email_alvo: string }
        Returns: boolean
      }
      seguranca_membro_interno: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      seguranca_pode_notificar: {
        Args: {
          destino: string
          foto_ator: string
          nome_ator: string
          texto_aviso: string
          tipo_aviso: string
        }
        Returns: boolean
      }
      seguranca_tem_papel: { Args: { papeis: string[] }; Returns: boolean }
      transferir_ouvidor: { Args: { destino_id: string }; Returns: undefined }
      vaga_aceita_inscricao: { Args: { p_vaga: string }; Returns: boolean }
      zerar_mes_banco_de_horas: { Args: { p_mes: string }; Returns: number }
    }
    Enums: {
      area_tipo:
        | "fiscal"
        | "contabil"
        | "dp"
        | "relacionamento"
        | "administrativo"
        | "ti"
      complexidade_tipo: "baixa" | "media" | "alta"
      plano_tipo: "basic" | "pro" | "plus" | "consultivo"
      tarefa_status: "aberta" | "em_andamento" | "concluida" | "atrasada"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      area_tipo: [
        "fiscal",
        "contabil",
        "dp",
        "relacionamento",
        "administrativo",
        "ti",
      ],
      complexidade_tipo: ["baixa", "media", "alta"],
      plano_tipo: ["basic", "pro", "plus", "consultivo"],
      tarefa_status: ["aberta", "em_andamento", "concluida", "atrasada"],
    },
  },
} as const
