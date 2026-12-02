const blockchainService = require('./utils/blockchainService');

async function setupBlockchain() {
    console.log('🔗 Initializing blockchain...');

    // Initialize connection to Ganache
    const connected = await blockchainService.initialize();

    if (!connected) {
        console.error('❌ Failed to connect to Ganache');
        console.log('Make sure Ganache is running: ganache --port 8545 (or Ganache GUI on port 7545)');
        return false;
    }

    // Load the current contract, but upgrade contracts deployed before revocation
    // was added because their ABI cannot support certificate revocation.
    let loaded = await blockchainService.loadContract();
    if (loaded && typeof blockchainService.contract.methods.revokeRecord !== 'function') {
        console.log('⚠️ Existing contract does not support revocation. Deploying the updated contract...');
        loaded = false;
    }

    if (!loaded) {
        console.log('📝 Deploying smart contract...');
        await blockchainService.deployContract();
        console.log('✅ Smart contract deployed successfully!');
    }

    const totalRecords = await blockchainService.getTotalRecords();
    console.log(`✅ Blockchain ready! Total records: ${totalRecords}`);

    return true;
}

setupBlockchain().catch(console.error);
