// Row types. Dataset tables keep the source column names exactly.
// All timestamps are ISO strings in IST: "YYYY-MM-DDTHH:MM:SS+05:30" (string-comparable).

export type Source = "original" | "user";
interface Meta { source?: Source; created_by?: string | null; updated_at?: string | null }

export interface EventRow { event_name: string; history_start: string; history_end: string; event_starts_at: string; event_ends_at: string; timezone: string; currency: string }
export interface Target { effective_at: string; qualified_brands_goal: number; confirmed_partnerships_goal: number; target_version: string }
export interface TeamMember { owner_id: string; owner_name: string }
export interface Brand extends Meta { brand_id: string; brand_name: string; industry: string; owner_id: string; owner_name?: string; created_at: string }
export interface Contact extends Meta { contact_id: string; contact_name: string; job_title: string; brand_id: string; brand_name?: string; created_at: string; do_not_contact?: boolean; phone?: string | null; email?: string | null; linkedin?: string | null; other_details?: string | null }
export interface Campaign extends Meta { sponsor_campaign_id: string; campaign_name: string; channel: string; objective: string; audience: string; owner_id: string; owner_name?: string; planned_start_at: string; planned_end_at: string; created_at: string }
export interface Interaction extends Meta {
  interaction_id: string; brand_id: string; contact_id: string; sponsor_campaign_id: string; channel: string;
  event_type: string; outcome: string; summary: string | null; occurred_at: string; attempt_id: string | null;
  origin_interaction_id: string | null; owner_id: string | null;
  brand_name?: string; contact_name?: string; campaign_name?: string;
}
export interface Qualification extends Meta { history_id: string; brand_id: string; brand_name?: string; qualification_status: string; reason: string; sponsor_campaign_id: string | null; source_campaign_name?: string; effective_at: string }
export interface Opportunity extends Meta { opportunity_id: string; opportunity_name: string; brand_id: string; brand_name?: string; primary_contact_id: string | null; primary_contact_name?: string; sponsor_campaign_id: string; originating_campaign_name?: string; support_type: string; created_at: string }
export interface OppHistory extends Meta { history_id: string; opportunity_id: string; opportunity_name?: string; brand_id: string; brand_name?: string; stage: string; proposed_value_inr: number | null; confirmed_value_inr: number | null; owner_id: string; owner_name?: string; effective_at: string; note?: string | null }
export interface Activation { activation_id: string; brand_id: string; brand_name?: string; opportunity_id: string; opportunity_name?: string; attendee_campaign_id: string; attendee_campaign_name: string; activation_note: string; linked_at: string }

export interface User { user_id: string; email: string; name: string; role: "member" | "lead"; owner_id: string | null }
export interface InteractionDetail { interaction_id: string; sentiment: string | null; notes: string | null; follow_up_needed: boolean; next_contact_date: string | null; next_action: string | null; budget_mentioned_inr: number | null; interest_areas: string | null; decision_maker_involved: boolean | null; objections: string | null }
export interface Task { task_id: string; title: string; description: string | null; linked_type: string | null; linked_id: string | null; contact_id: string | null; owner_id: string; due_date: string | null; priority: string; status: string; source: string; created_by: string | null; created_at: string; completed_at: string | null }
export interface TaskComment { comment_id: string; task_id: string; author_id: string; text: string; created_at: string }
export interface Decision { decision_id: string; sponsor_campaign_id: string; decision: string; reason: string; flag_at_time: string | null; decided_by: string; decided_at: string }
export interface CampaignStatus { sponsor_campaign_id: string; status: string; updated_by: string | null; updated_at: string }
export interface DealNote { note_id: string; opportunity_id: string; author_id: string; text: string; created_at: string }
export interface Dismissed { item_key: string; user_id: string; reason: string; dismissed_at: string }

export interface Settings { stall_days: number; hot_lead_days: number; overload_factor: number; min_finished_deals: number }

export interface DB {
  event: EventRow; targets: Target[]; team: TeamMember[]; brands: Brand[]; contacts: Contact[]; campaigns: Campaign[];
  interactions: Interaction[]; qualification: Qualification[]; opportunities: Opportunity[]; oppHistory: OppHistory[];
  activations: Activation[]; users: User[]; interactionDetails: InteractionDetail[]; tasks: Task[]; taskComments: TaskComment[];
  decisions: Decision[]; campaignStatus: CampaignStatus[]; dealNotes: DealNote[]; dismissed: Dismissed[]; settings: Settings;
}
