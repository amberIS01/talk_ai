// tests/zadarma-credit-test.js - CREDIT MONITORING
const ZadarmaService = require('../src/services/zadarma');
const { supabase } = require('../src/services/supabase');

class CreditTester {
  constructor() {
    this.zadarma = new ZadarmaService();
  }

  async runCreditTests() {
    console.log('💰 ZADARMA CREDIT USAGE TEST\n');
  
    try {
      await this.checkCurrentBalance();
      await this.testCreditProtection();
      await this.estimateUsageCosts();
      await this.generateUsageReport();
    
    } catch (error) {
      console.error('❌ Credit test failed:', error);
    }
  }

  async checkCurrentBalance() {
    console.log('🔍 Current Balance Check');
  
    const balance = await this.zadarma.getBalance();
    const available = await this.zadarma.checkCreditsAvailable();
  
    console.log(`  Balance: $${balance.balance || 'N/A'}`);
    console.log(`  Currency: ${balance.currency || 'N/A'}`);
    console.log(`  Credits Available: ${available}`);
    console.log(`  Mode: ${balance.is_mock ? 'MOCK' : 'LIVE'}\n`);
  }

  async testCreditProtection() {
    console.log('🛡️  Credit Protection Test');
  
    const testNumbers = [
      process.env.DEMO_PHONE_NUMBER,
      '+1-999-UNAUTHORIZED',
      '+57-300-TEST-123'
    ];
  
    for (const phone of testNumbers) {
      try {
        const result = await this.zadarma.initiateCallback(phone);
        console.log(`  ${phone}: ${result.is_mock ? 'Protected (Mock)' : 'REAL CALL - CHECK!'}`);
      } catch (error) {
        console.log(`  ${phone}: Error - ${error.message}`);
      }
    }
  
    console.log('');
  }

  async estimateUsageCosts() {
    console.log('💸 Usage Cost Estimation');
  
    const scenarios = [
      { name: 'Single test call', calls: 1, cost: 0.02 },
      { name: 'Demo day (3 calls)', calls: 3, cost: 0.06 },
      { name: 'Full demo day (5 calls)', calls: 5, cost: 0.10 },
    ];
  
    for (const scenario of scenarios) {
      console.log(`  ${scenario.name}: ${scenario.calls} calls = ~$${scenario.cost.toFixed(3)}`);
    }
  
    console.log('\n  💡 Recommended: Save $0.35 for demo day');
    console.log('  💡 Current reserve: $0.10 for emergencies\n');
  }

  async generateUsageReport() {
    console.log('📊 Credit Usage Report');
  
    try {
      const { data: usage } = await supabase
        .from('credit_usage')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);
    
      if (usage && usage.length > 0) {
        console.log('  Recent usage:');
        usage.forEach(record => {
          console.log(`    ${record.created_at.split('T')[0]}: $${record.cost} - ${record.notes}`);
        });
      } else {
        console.log('  No usage recorded yet');
      }
    
    } catch (error) {
      console.log('  Unable to fetch usage data');
    }
  
    console.log('\n  🎯 Credit Management Status:');
    console.log(`    Credit Limit: $${process.env.ZADARMA_CREDIT_LIMIT || '0.50'}`);
    console.log(`    Credit Reserve: $${process.env.ZADARMA_CREDIT_RESERVE || '0.10'}`);
    console.log(`    Real Calling: ${process.env.USE_REAL_CALLING === 'true' ? 'ENABLED' : 'DISABLED'}`);
  }
}

if (require.main === module) {
  const tester = new CreditTester();
  tester.runCreditTests().catch(console.error);
}

module.exports = CreditTester;