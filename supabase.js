import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_CONFIG } from './config.js';

// Create Supabase client
const supabase = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);

// Generate Pype ID
function generatePypeId() {
    const chars = '0123456789ABCDEF';
    let id = '';
    for (let i = 0; i < 6; i++) {
        id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `pype-${id}`;
}

// Get or create Pype ID
async function getOrCreatePypeId() {
    // Check localStorage first
    let pypeId = localStorage.getItem('pype_id');
    
    if (!pypeId) {
        // Generate new Pype ID
        pypeId = generatePypeId();
        localStorage.setItem('pype_id', pypeId);
        
        // Save to database
        try {
            const { error } = await supabase
                .from('users')
                .insert([{
                    id: pypeId,
                    created_at: new Date().toISOString(),
                    last_active: new Date().toISOString()
                }]);
            
            if (error) {
                console.error('Error saving user:', error.message);
                // Continue with local storage only
            }
        } catch (error) {
            console.error('Database error:', error);
            // Continue with local storage only
        }
    }
    
    return pypeId;
}

// Check if Pype ID exists
async function checkPypeIdExists(pypeId) {
    try {
        const { data, error } = await supabase
            .from('users')
            .select('id')
            .eq('id', pypeId)
            .maybeSingle();
        
        if (error) {
            console.error('Error checking Pype ID:', error);
            return false;
        }
        
        return !!data;
    } catch (error) {
        console.error('Error:', error);
        return false;
    }
}

// Create file transfer
async function createFileTransfer(transferData) {
    try {
        const { data, error } = await supabase
            .from('transfers')
            .insert([transferData])
            .select()
            .single();
        
        if (error) {
            console.error('Error creating transfer:', error);
            return null;
        }
        
        return data;
    } catch (error) {
        console.error('Error:', error);
        return null;
    }
}

// Get pending transfers
async function getPendingTransfers(receiverId) {
    try {
        const { data, error } = await supabase
            .from('transfers')
            .select('*')
            .eq('receiver_id', receiverId)
            .eq('status', 'pending')
            .order('created_at', { ascending: false });
        
        if (error) {
            console.error('Error fetching transfers:', error);
            return [];
        }
        
        return data || [];
    } catch (error) {
        console.error('Error:', error);
        return [];
    }
}

// Update transfer status
async function updateTransferStatus(transferId, status) {
    try {
        const { error } = await supabase
            .from('transfers')
            .update({ status: status })
            .eq('id', transferId);
        
        if (error) {
            console.error('Error updating transfer:', error);
            return false;
        }
        
        return true;
    } catch (error) {
        console.error('Error:', error);
        return false;
    }
}

export {
    supabase,
    getOrCreatePypeId,
    checkPypeIdExists,
    createFileTransfer,
    getPendingTransfers,
    updateTransferStatus
};