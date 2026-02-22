import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = 'https://tlzqxmzexdjpflhwcidu.supabase.co';
export const supabaseKey = 'sb_publishable_wvbA31DznagMRAuO5KFquA_C9Ih0tIi';

export const supabase = createClient(supabaseUrl, supabaseKey);